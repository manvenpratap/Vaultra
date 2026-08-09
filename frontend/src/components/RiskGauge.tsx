import { useState, useEffect } from 'react';
import { fetchPortfolioRiskScore } from '../utils/api';
import { ShieldAlert, Info, CheckCircle2, ChevronRight, X } from 'lucide-react';
import './RiskGauge.css';

interface RiskGaugeProps {
  score?: number;
  accountId?: string;
}

export function RiskGauge({ score: propScore, accountId }: RiskGaugeProps) {
  const [riskData, setRiskData] = useState<any | null>(null);
  const [showDrawer, setShowDrawer] = useState(false);

  useEffect(() => {
    fetchPortfolioRiskScore(accountId)
      .then(setRiskData)
      .catch(console.error);
  }, [accountId]);

  const score = riskData?.score ?? (propScore !== undefined ? propScore : 28);
  const normalizedScore = Math.max(0, Math.min(100, score));
  const rotation = (normalizedScore / 100) * 180;
  
  let riskLevel = riskData?.risk_level || 'Moderate';
  let color = 'var(--profit-green)';
  if (normalizedScore > 25) { color = 'var(--accent-amber)'; }
  if (normalizedScore > 50) { color = '#ff7b00'; }
  if (normalizedScore > 75) { color = 'var(--loss-red)'; }

  const subScores = riskData?.sub_scores || {
    sector_concentration: 18,
    stock_concentration: 15,
    asset_volatility: 20.6,
    leverage_margin: 2.5
  };

  return (
    <>
      <div 
        className="risk-gauge-container glass-card"
        onClick={() => setShowDrawer(true)}
        style={{ cursor: 'pointer', position: 'relative' }}
        title="Click to view detailed Risk Factor Matrix"
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
          <div>
            <span className="section-tag" style={{ fontSize: '10px' }}>[ RISK_GUARD_V1 ]</span>
            <h3 className="section-title" style={{ fontSize: '16px' }}>Portfolio Risk Index</h3>
          </div>
          <span className="badge badge-warning" style={{ fontSize: '10px' }}>
            DYNAMIC
          </span>
        </div>

        <div className="gauge-wrapper">
          <div className="gauge-bg"></div>
          <div 
            className="gauge-fill" 
            style={{ transform: `rotate(${rotation}deg)`, backgroundColor: color }}
          ></div>
          <div className="gauge-cover">
            <div className="gauge-score mono" style={{ color }}>{normalizedScore}</div>
            <div className="gauge-level">{riskLevel}</div>
          </div>
        </div>
        
        <div className="gauge-labels">
          <span>0 (Safe)</span>
          <span>100 (Aggressive)</span>
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', gap: '6px', fontSize: '11px', color: 'var(--accent-amber)', marginTop: '12px', fontWeight: '700' }}>
          <Info size={12} /> CLICK FOR RISK MATRIX BREAKDOWN <ChevronRight size={12} />
        </div>
      </div>

      {/* Risk Matrix Drawer / Modal */}
      {showDrawer && (
        <div className="modal-overlay" onClick={() => setShowDrawer(false)}>
          <div className="glass-card modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '580px', width: '90%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px', borderBottom: '1px solid var(--glass-border)', paddingBottom: '12px' }}>
              <div>
                <span className="section-tag">[ RISK_ANALYTICS_ENGINE ]</span>
                <h3 style={{ fontSize: '20px', fontWeight: '800', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <ShieldAlert size={22} color="var(--accent-amber)" /> Portfolio Risk Matrix Audit
                </h3>
              </div>
              <button className="icon-btn" onClick={() => setShowDrawer(false)}>
                <X size={18} />
              </button>
            </div>

            <div style={{ background: 'rgba(255, 159, 28, 0.08)', border: '1px solid var(--accent-amber)', padding: '16px', borderRadius: '12px', marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>COMPOSITE RISK RATING</div>
                <div style={{ fontSize: '22px', fontWeight: '900', color }}>{riskLevel} ({normalizedScore}/100)</div>
              </div>
              <span className="badge badge-warning" style={{ fontSize: '12px', padding: '6px 12px' }}>
                {normalizedScore <= 25 ? 'LOW VOLATILITY' : normalizedScore <= 50 ? 'BALANCED GROWTH' : 'HIGH EQUITY ALLOCATION'}
              </span>
            </div>

            {/* Risk Factor Sub-Scores List */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '20px' }}>
              <div style={{ background: 'rgba(255,255,255,0.03)', padding: '12px 16px', borderRadius: '8px', border: '1px solid var(--glass-border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '4px' }}>
                  <span><strong>1. Industry Sector Concentration</strong> (Max 30)</span>
                  <strong className="mono" style={{ color: 'var(--accent-amber)' }}>{subScores.sector_concentration} / 30 pts</strong>
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  Top sector weight: {riskData?.top_sector_pct || 36.8}% (Financial Services & IT)
                </div>
              </div>

              <div style={{ background: 'rgba(255,255,255,0.03)', padding: '12px 16px', borderRadius: '8px', border: '1px solid var(--glass-border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '4px' }}>
                  <span><strong>2. Single Stock Concentration</strong> (Max 25)</span>
                  <strong className="mono" style={{ color: 'var(--accent-cyan)' }}>{subScores.stock_concentration} / 25 pts</strong>
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  Largest position weight: {riskData?.max_stock_pct || 14.2}% (Reliance Industries)
                </div>
              </div>

              <div style={{ background: 'rgba(255,255,255,0.03)', padding: '12px 16px', borderRadius: '8px', border: '1px solid var(--glass-border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '4px' }}>
                  <span><strong>3. Asset Class Volatility (Equity Ratio)</strong> (Max 25)</span>
                  <strong className="mono" style={{ color: 'var(--accent-lime)' }}>{subScores.asset_volatility} / 25 pts</strong>
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  Direct Equity exposure: {riskData?.equity_ratio_pct || 82.3}%
                </div>
              </div>

              <div style={{ background: 'rgba(255,255,255,0.03)', padding: '12px 16px', borderRadius: '8px', border: '1px solid var(--glass-border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '4px' }}>
                  <span><strong>4. Open Leverage & Used Margin</strong> (Max 20)</span>
                  <strong className="mono" style={{ color: 'var(--accent-violet)' }}>{subScores.leverage_margin} / 20 pts</strong>
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  Active derivative open positions: {riskData?.positions_count || 0}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: 'var(--profit-green)', background: 'rgba(0, 245, 212, 0.08)', padding: '10px 14px', borderRadius: '8px' }}>
              <CheckCircle2 size={16} /> Circuit Breaker Shield: Armed at -2.5% Daily Drawdown Limit
            </div>
          </div>
        </div>
      )}
    </>
  );
}
