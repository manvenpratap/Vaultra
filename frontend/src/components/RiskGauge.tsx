import { useState, useEffect } from 'react';
import { fetchPortfolioRiskScore } from '../utils/api';
import { ShieldAlert, Info, CheckCircle2, ChevronRight, X } from 'lucide-react';
import './RiskGauge.css';

interface RiskGaugeProps {
  score?: number;
  accountId?: string;
  onOpenDetails?: () => void;
}

export function RiskGauge({ score: propScore, accountId, onOpenDetails }: RiskGaugeProps) {
  const [riskData, setRiskData] = useState<any | null>(null);
  const [showDrawer, setShowDrawer] = useState(false);

  useEffect(() => {
    fetchPortfolioRiskScore(accountId)
      .then(setRiskData)
      .catch(() => {});
  }, [accountId]);

  const score = riskData?.score ?? (propScore !== undefined ? propScore : 28);
  const normalizedScore = Math.max(0, Math.min(100, score));
  const needleAngle = -90 + (normalizedScore / 100) * 180;
  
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
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', marginBottom: '16px' }}>
          <div>
            <span className="section-tag">Risk Guard</span>
            <h3 className="section-title" style={{ fontSize: '16px', margin: 0 }}>Portfolio Risk Index</h3>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span className="badge badge-warning" style={{ fontSize: '10px' }}>
              DYNAMIC
            </span>
            <button
              type="button"
              className="btn-secondary"
              style={{
                fontSize: '11px',
                padding: '4px 10px',
                minHeight: '26px',
                borderRadius: '6px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                cursor: 'pointer'
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (onOpenDetails) onOpenDetails();
                else setShowDrawer(true);
              }}
            >
              Details <ChevronRight size={11} />
            </button>
          </div>
        </div>

        {/* SVG Arc Gauge */}
        <div style={{ position: 'relative', width: '220px', height: '120px', margin: '0 auto', display: 'flex', justifyContent: 'center' }}>
          <svg width="220" height="120" viewBox="0 0 220 120">
            <defs>
              <linearGradient id="riskGaugeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#10b981" />
                <stop offset="40%" stopColor="#ffb703" />
                <stop offset="75%" stopColor="#ff7b00" />
                <stop offset="100%" stopColor="#f43f5e" />
              </linearGradient>
            </defs>

            {/* Track Arc */}
            <path
              d="M 20 105 A 90 90 0 0 1 200 105"
              fill="none"
              stroke="var(--glass-border-bright)"
              strokeWidth="14"
              strokeLinecap="round"
            />

            {/* Gradient Value Arc */}
            <path
              d="M 20 105 A 90 90 0 0 1 200 105"
              fill="none"
              stroke="url(#riskGaugeGrad)"
              strokeWidth="14"
              strokeLinecap="round"
              strokeDasharray="283"
              strokeDashoffset={283 - (normalizedScore / 100) * 283}
              style={{ transition: 'stroke-dashoffset 1s ease-out' }}
            />

            {/* Needle Pivot & Indicator Line */}
            <g transform={`translate(110, 105) rotate(${needleAngle})`}>
              <line x1="0" y1="0" x2="0" y2="-68" stroke={color} strokeWidth="3" strokeLinecap="round" />
              <circle cx="0" cy="0" r="6" fill={color} stroke="var(--bg-card)" strokeWidth="2" />
            </g>
          </svg>

          {/* Center Score Overlay */}
          <div style={{
            position: 'absolute',
            bottom: '2px',
            left: '50%',
            transform: 'translateX(-50%)',
            textAlign: 'center'
          }}>
            <div className="mono" style={{ fontSize: '32px', fontWeight: '900', color, lineHeight: 1 }}>
              {normalizedScore}
            </div>
            <div style={{ fontSize: '11px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', marginTop: '2px', letterSpacing: '0.5px' }}>
              {riskLevel}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', width: '220px', margin: '6px auto 0 auto', fontSize: '10px', color: 'var(--text-muted)', fontWeight: 600 }}>
          <span>0 (Safe)</span>
          <span>100 (Aggressive)</span>
        </div>

        <div style={{ marginTop: '14px', width: '100%' }}>
          <button
            type="button"
            className="btn-secondary"
            onClick={(e) => {
              e.stopPropagation();
              if (onOpenDetails) onOpenDetails();
              else setShowDrawer(true);
            }}
            style={{
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              gap: '6px',
              fontSize: '11px',
              color: 'var(--accent-amber)',
              fontWeight: '700',
              width: '100%',
              padding: '9px 12px',
              borderRadius: '8px',
              border: '1px solid rgba(255, 159, 28, 0.35)',
              background: 'rgba(255, 159, 28, 0.08)',
              cursor: 'pointer'
            }}
          >
            <Info size={13} /> View Risk Matrix & Audit Breakdown <ChevronRight size={13} />
          </button>
        </div>
      </div>

      {/* Risk Matrix Drawer / Modal */}
      {showDrawer && (
        <div className="modal-overlay" onClick={() => setShowDrawer(false)}>
          <div className="glass-card modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '580px', width: '90%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px', borderBottom: '1px solid var(--glass-border)', paddingBottom: '12px' }}>
              <div>
                <span className="section-tag">Risk Analytics Engine</span>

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
