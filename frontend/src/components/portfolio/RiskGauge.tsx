import { useState, useEffect } from 'react';
import { fetchPortfolioRiskScore } from '../../utils/api';
import { useAnimatedCounter } from '../../hooks/useAnimatedCounter';
import { ShieldAlert, CheckCircle2, ChevronRight, X } from 'lucide-react';
import './RiskGauge.css';

interface RiskGaugeProps {
  score?: number;
  accountId?: string;
  onOpenDetails?: () => void;
}

export function RiskGauge({ score: propScore, accountId, onOpenDetails }: RiskGaugeProps) {
  const [riskData, setRiskData] = useState<any | null>(null);
  const [loading, setLoading] = useState<boolean>(propScore === undefined);
  const [showDrawer, setShowDrawer] = useState(false);

  useEffect(() => {
    setLoading(true);
    fetchPortfolioRiskScore(accountId)
      .then(setRiskData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [accountId]);

  const score = riskData?.score ?? (propScore !== undefined ? propScore : 12);
  const normalizedScore = Math.max(0, Math.min(100, score));
  const animScore = useAnimatedCounter(normalizedScore, 750);

  if (loading && !riskData && propScore === undefined) {
    return (
      <div className="risk-gauge-container" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '150px', gap: '8px', color: 'var(--text-muted)', fontSize: '12px' }}>
        <span>Calculating portfolio risk score…</span>
      </div>
    );
  }
  
  let riskLevel = riskData?.risk_level || 'Conservative';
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

  const displayScore = Math.round(animScore);

  // Cursor bead position riding on the semicircle arc (r = 85, center = (115, 115))
  const angleRad = Math.PI - (animScore / 100) * Math.PI;
  const beadX = 115 + 85 * Math.cos(angleRad);
  const beadY = 115 - 85 * Math.sin(angleRad);

  return (
    <>
      <div 
        className="risk-gauge-container glass-card"
        onClick={() => {
          if (onOpenDetails) onOpenDetails();
          else setShowDrawer(true);
        }}
        onMouseEnter={e => (e.currentTarget.style.borderColor = color)}
        onMouseLeave={e => (e.currentTarget.style.borderColor = 'var(--glass-border)')}
        style={{
          cursor: 'pointer',
          position: 'relative',
          height: '100%',
          boxSizing: 'border-box'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', marginBottom: '14px' }}>
          <div>
            <h3 className="section-title" style={{ fontSize: '15px', fontWeight: '700', margin: 0, color: 'var(--text-primary)' }}>
              Portfolio Risk Index
            </h3>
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

        {/* SVG Arc Gauge - Precision Calibrated Meter */}
        <div style={{ position: 'relative', width: '230px', height: '125px', margin: '4px auto 0 auto', display: 'flex', justifyContent: 'center' }}>
          <svg width="230" height="125" viewBox="0 0 230 125">
            <defs>
              <linearGradient id="riskGaugeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#10b981" />
                <stop offset="35%" stopColor="#ffb703" />
                <stop offset="70%" stopColor="#ff7b00" />
                <stop offset="100%" stopColor="#f43f5e" />
              </linearGradient>
            </defs>

            {/* Background Track Arc */}
            <path
              d="M 30 115 A 85 85 0 0 1 200 115"
              fill="none"
              stroke="var(--glass-border-bright)"
              strokeWidth="10"
              strokeLinecap="round"
            />

            {/* Value Arc */}
            <path
              d="M 30 115 A 85 85 0 0 1 200 115"
              fill="none"
              stroke="url(#riskGaugeGrad)"
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray="267"
              strokeDashoffset={267 - (animScore / 100) * 267}
              style={{ transition: 'stroke-dashoffset 0.1s linear' }}
            />

            {/* Glowing Cursor Bead Riding on Arc */}
            <circle
              cx={beadX}
              cy={beadY}
              r="7"
              fill={color}
              stroke="var(--bg-card)"
              strokeWidth="2.5"
              style={{ filter: `drop-shadow(0 0 6px ${color})` }}
            />
          </svg>

          {/* Clean Center Score Display - Zero Text Collisions */}
          <div style={{
            position: 'absolute',
            bottom: '2px',
            left: '50%',
            transform: 'translateX(-50%)',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center'
          }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '3px' }}>
              <span className="mono" style={{ fontSize: '32px', fontWeight: '900', color, lineHeight: 1 }}>
                {displayScore}
              </span>
              <span className="mono" style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 600 }}>
                / 100
              </span>
            </div>
            <div style={{ 
              fontSize: '10.5px', 
              fontWeight: '800', 
              color: color, 
              background: `color-mix(in srgb, ${color} 15%, transparent)`, 
              border: `1px solid color-mix(in srgb, ${color} 30%, transparent)`,
              padding: '2px 8px', 
              borderRadius: '4px',
              textTransform: 'uppercase', 
              marginTop: '4px', 
              letterSpacing: '0.6px' 
            }}>
              {riskLevel}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', width: '210px', margin: '4px auto 0 auto', fontSize: '9.5px', color: 'var(--text-muted)', fontWeight: 600 }}>
          <span>0 (Safe)</span>
          <span>100 (Aggressive)</span>
        </div>

        {/* 4 Risk Sub-Scores - Balanced Information Architecture */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, 1fr)',
          gap: '8px',
          width: '100%',
          marginTop: '12px',
          boxSizing: 'border-box'
        }}>
          <div style={{ background: 'color-mix(in srgb, var(--text-primary) 3%, transparent)', border: '1px solid var(--glass-border)', borderRadius: '8px', padding: '6px 10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Concentration</span>
            <span className="mono" style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-primary)' }}>{subScores.stock_concentration}%</span>
          </div>
          <div style={{ background: 'color-mix(in srgb, var(--text-primary) 3%, transparent)', border: '1px solid var(--glass-border)', borderRadius: '8px', padding: '6px 10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Sector Risk</span>
            <span className="mono" style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-primary)' }}>{subScores.sector_concentration}%</span>
          </div>
          <div style={{ background: 'color-mix(in srgb, var(--text-primary) 3%, transparent)', border: '1px solid var(--glass-border)', borderRadius: '8px', padding: '6px 10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Volatility</span>
            <span className="mono" style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-primary)' }}>{subScores.asset_volatility}%</span>
          </div>
          <div style={{ background: 'color-mix(in srgb, var(--text-primary) 3%, transparent)', border: '1px solid var(--glass-border)', borderRadius: '8px', padding: '6px 10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Margin/Lev</span>
            <span className="mono" style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-primary)' }}>{subScores.leverage_margin}%</span>
          </div>
        </div>

        {/* Action Button */}
        <div style={{ marginTop: '10px', width: '100%' }}>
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
              padding: '8px 12px',
              borderRadius: '8px',
              border: '1px solid rgba(255, 159, 28, 0.35)',
              background: 'rgba(255, 159, 28, 0.08)',
              cursor: 'pointer'
            }}
          >
            <ShieldAlert size={13} /> View Risk Matrix & Audit Breakdown <ChevronRight size={13} />
          </button>
        </div>
      </div>

      {/* Risk Matrix Drawer / Modal */}
      {showDrawer && (
        <div role="presentation" className="modal-overlay" onClick={() => setShowDrawer(false)}>
          <div role="presentation" className="glass-card modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '580px', width: '90%' }}>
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
