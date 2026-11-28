import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { formatCurrency, formatPercent, getPnlClass } from '../../utils/formatters';
import { PortfolioSummary } from '../../types';
import { Layers, PieChart, ShieldCheck, ArrowUpRight, ArrowDownRight, Calculator, X } from 'lucide-react';
import './ReturnBreakdownModal.css';

interface ReturnBreakdownModalProps {
  summary: PortfolioSummary | null;
  analyzerData: any | null;
  onClose: () => void;
}

export function ReturnBreakdownModal({ summary, analyzerData, onClose }: ReturnBreakdownModalProps) {
  // Lock background body scroll while modal is mounted
  useEffect(() => {
    if (!summary) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [summary]);

  // Close on ESC keypress
  useEffect(() => {
    if (!summary) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [summary, onClose]);

  if (!summary) return null;

  const totalValue = summary.total_value ?? summary.totalValue ?? 0;
  const totalInvested = summary.total_invested ?? summary.totalInvested ?? 0;
  const totalPnl = summary.total_pnl ?? summary.totalPnl ?? 0;
  const totalPnlPct = totalInvested > 0 ? (totalPnl / totalInvested) * 100 : (summary.total_pnl_pct ?? summary.totalPnlPct ?? 0);
  const isPnlPositive = totalPnl >= 0;

  // Direct Equity Stocks performance ONLY (strictly separated)
  const stockValue = summary.total_stock_value ?? summary.totalStockValue ?? 0;
  const stockInvested = summary.total_stock_invested ?? summary.totalStockInvested ?? 0;
  const stockPnl = summary.total_stock_pnl ?? summary.totalStockPnl ?? (stockValue - stockInvested);
  const stockPnlPct = stockInvested > 0 ? (stockPnl / stockInvested) * 100 : 0;

  // Mutual Funds performance ONLY (strictly separated)
  const mfValue = summary.total_mf_value ?? summary.totalMfValue ?? 0;
  const mfInvested = summary.total_mf_invested ?? summary.totalMfInvested ?? 0;
  const mfPnl = summary.total_mf_pnl ?? summary.totalMfPnl ?? (mfValue - mfInvested);
  const mfPnlPct = mfInvested > 0 ? (mfPnl / mfInvested) * 100 : 0;

  const accounts = analyzerData?.accounts_breakdown || [];

  const modalContent = (
    <div className="modal-overlay" onClick={onClose} role="dialog" aria-modal="true">
      <div role="presentation" className="glass-card modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '640px', width: '92%', maxHeight: '90dvh', overflowY: 'auto' }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px', borderBottom: '1px solid var(--glass-border)', paddingBottom: '14px' }}>
          <div>
            <span className="section-tag">Aggregated Return Audit</span>
            <h3 style={{ fontSize: '20px', fontWeight: '800', margin: '4px 0 0 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Calculator size={20} color="var(--accent-amber)" /> Return % Audit & Capital Breakdown
            </h3>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close modal" style={{ background: 'rgba(255,255,255,0.05)', border: 'none', cursor: 'pointer', padding: '6px', borderRadius: '50%', color: 'var(--text-secondary)' }}>
            <X size={18} />
          </button>

        </div>

        {/* Master Formula Card */}
        <div style={{ background: 'rgba(255, 159, 28, 0.08)', border: '1px solid var(--accent-amber)', padding: '16px', borderRadius: '12px', marginBottom: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <div style={{ fontSize: '11px', fontWeight: '700', color: 'var(--accent-amber)', textTransform: 'uppercase', letterSpacing: '0.8px' }}>
              AUDITED CAPITAL SUMMARY & FORMULA
            </div>
            <div className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              PORTFOLIO VALUE: <strong style={{ color: 'var(--text-primary)' }}>{formatCurrency(totalValue)}</strong>
            </div>
          </div>
          <div className="mono" style={{ fontSize: '12px', color: 'var(--text-secondary)', background: 'var(--bg-card)', padding: '10px 14px', borderRadius: '8px', marginBottom: '14px', border: '1px solid var(--border-subtle)' }}>
            Aggregated Return % = (Total Net P&L ÷ Total Invested Capital) × 100
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px', textAlign: 'center' }}>
            <div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>INVESTED CAPITAL</div>
              <div className="mono" style={{ fontSize: '18px', fontWeight: '800', color: 'var(--text-primary)' }}>
                {formatCurrency(totalInvested)}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>NET PROFIT / LOSS</div>
              <div className={`mono ${getPnlClass(totalPnl)}`} style={{ fontSize: '18px', fontWeight: '800' }}>
                {formatCurrency(totalPnl)}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>AGGREGATED RETURN %</div>
              <div className={`mono ${getPnlClass(totalPnlPct)}`} style={{ fontSize: '20px', fontWeight: '900', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
                {isPnlPositive ? <ArrowUpRight size={18} /> : <ArrowDownRight size={18} />}
                {formatPercent(totalPnlPct)}
              </div>
            </div>
          </div>
        </div>

        {/* Asset Class Breakdown */}
        <div style={{ marginBottom: '24px' }}>
          <span className="section-tag">Asset Class Performance</span>
          <h4 style={{ fontSize: '15px', fontWeight: '800', margin: '4px 0 12px 0' }}>Yield Breakdown by Asset Class</h4>
          
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {/* Direct Equity Stocks */}
            <div style={{ background: 'rgba(255, 255, 255, 0.03)', padding: '14px', borderRadius: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid var(--glass-border)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Layers size={18} color="var(--accent-amber)" />
                <div>
                  <div style={{ fontWeight: '700', fontSize: '14px', color: 'var(--text-primary)' }}>Direct Equity Stocks</div>
                  <div className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    Invested: {formatCurrency(stockInvested)} | Current: {formatCurrency(stockValue)}
                  </div>
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div className={`mono ${getPnlClass(stockPnl)}`} style={{ fontWeight: '800', fontSize: '15px' }}>
                  {formatCurrency(stockPnl)}
                </div>
                <div className={`mono ${getPnlClass(stockPnlPct)}`} style={{ fontSize: '12px', fontWeight: '700' }}>
                  {formatPercent(stockPnlPct)} Yield
                </div>
              </div>
            </div>

            {/* Mutual Funds */}
            <div style={{ background: 'rgba(255, 255, 255, 0.03)', padding: '14px', borderRadius: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid var(--glass-border)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <PieChart size={18} color="var(--accent-lime)" />
                <div>
                  <div style={{ fontWeight: '700', fontSize: '14px', color: 'var(--text-primary)' }}>Mutual Fund Folios</div>
                  <div className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    Invested: {formatCurrency(mfInvested)} | Current: {formatCurrency(mfValue)}
                  </div>
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div className={`mono ${getPnlClass(mfPnl)}`} style={{ fontWeight: '800', fontSize: '15px' }}>
                  {formatCurrency(mfPnl)}
                </div>
                <div className={`mono ${getPnlClass(mfPnlPct)}`} style={{ fontSize: '12px', fontWeight: '700' }}>
                  {formatPercent(mfPnlPct)} Yield
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Per-Account Family Yield Breakdown */}
        {accounts.length > 0 && (
          <div>
            <span className="section-tag">Account Vault Performance</span>
            <h4 style={{ fontSize: '15px', fontWeight: '800', margin: '4px 0 12px 0' }}>Yield Breakdown by Family Account</h4>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {accounts.map((acc: any) => {
                const accInv = acc.total_account_invested || (acc.stock_invested + acc.mf_invested) || 0;
                const accPnl = acc.total_account_pnl || 0;
                const accPnlPct = acc.total_account_pnl_pct || (accInv > 0 ? (accPnl / accInv) * 100 : 0);

                return (
                  <div key={acc.account_id || acc.user_id} style={{ background: 'rgba(255, 255, 255, 0.03)', padding: '14px', borderRadius: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid var(--glass-border)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <ShieldCheck size={18} color="var(--accent-cyan)" />
                      <div>
                        <div style={{ fontWeight: '700', fontSize: '14px', color: 'var(--text-primary)' }}>{acc.label}</div>
                        <div className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                          {acc.broker} ({acc.user_id}) | Capital: {formatCurrency(accInv)}
                        </div>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div className={`mono ${getPnlClass(accPnl)}`} style={{ fontWeight: '800', fontSize: '15px' }}>
                        {formatCurrency(accPnl)}
                      </div>
                      <div className={`mono ${getPnlClass(accPnlPct)}`} style={{ fontSize: '12px', fontWeight: '700' }}>
                        {formatPercent(accPnlPct)} Return
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
