import { useState, useEffect, useMemo } from 'react';
import * as d3 from 'd3';
import { fetchPortfolioRiskScore } from '../../utils/api';
import { useAnimatedCounter } from '../../hooks/useAnimatedCounter';
import { ShieldAlert, CheckCircle2, ChevronRight, X } from 'lucide-react';
import './RiskGauge.css';

interface RiskGaugeProps {
  score?: number;
  accountId?: string;
  onOpenDetails?: () => void;
}

const RISK_SEGMENTS = [
  { label: 'Conservative', start: 0, end: 20, color: '#10b981' },
  { label: 'Moderate', start: 20, end: 40, color: '#06b6d4' },
  { label: 'Elevated', start: 40, end: 65, color: '#f59e0b' },
  { label: 'High Risk', start: 65, end: 100, color: '#f43f5e' },
] as const;

const SUB_METRIC_SPEC = [
  { key: 'stock_concentration', label: 'Concentration', max: 20, color: '#6366f1' },
  { key: 'sector_concentration', label: 'Sector Risk', max: 20, color: '#06b6d4' },
  { key: 'asset_volatility', label: 'Volatility', max: 20, color: '#f59e0b' },
  { key: 'leverage_margin', label: 'Margin/Lev', max: 15, color: '#ec4899' },
] as const;

const MAJOR_TICKS = [0, 25, 50, 75, 100];
const MINOR_TICKS = Array.from({ length: 21 }, (_, i) => i * 5);

export function RiskGauge({ score: propScore, accountId, onOpenDetails }: RiskGaugeProps) {
  const [riskData, setRiskData] = useState<any | null>(null);
  const [loading, setLoading] = useState<boolean>(propScore === undefined);
  const [showDrawer, setShowDrawer] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchPortfolioRiskScore(accountId)
      .then((res) => {
        if (!cancelled) setRiskData(res);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [accountId]);

  const rawScore = riskData?.score ?? propScore;
  const hasScore = rawScore !== undefined && rawScore !== null && !Number.isNaN(Number(rawScore));
  const normalizedScore = hasScore ? Math.max(0, Math.min(100, Number(rawScore))) : 0;
  const animScore = useAnimatedCounter(normalizedScore, 750);

  const angleScale = useMemo(
    () => d3.scaleLinear().domain([0, 100]).range([-Math.PI / 2, Math.PI / 2]).clamp(true),
    []
  );

  const { segments, progressPath } = useMemo(() => {
    const arcGen = d3
      .arc<{ start: number; end: number }>()
      .innerRadius(75)
      .outerRadius(91)
      .startAngle((d) => angleScale(d.start))
      .endAngle((d) => angleScale(d.end))
      .cornerRadius(4)
      .padAngle(0.025);

    const activeEnd = Math.max(0.5, animScore);
    const progArc = d3
      .arc<{ start: number; end: number }>()
      .innerRadius(75)
      .outerRadius(91)
      .startAngle(() => angleScale(0))
      .endAngle(() => angleScale(activeEnd))
      .cornerRadius(5);

    return {
      segments: RISK_SEGMENTS.map((seg) => ({
        ...seg,
        path: arcGen({ start: seg.start, end: seg.end }) ?? '',
      })),
      progressPath: animScore > 0.2 ? (progArc({ start: 0, end: activeEnd }) ?? '') : '',
    };
  }, [angleScale, animScore]);

  if (loading && !riskData && propScore === undefined) {
    return (
      <div className="risk-gauge-container risk-gauge-loading">
        <span>Calculating portfolio risk score…</span>
      </div>
    );
  }

  const activeSegment =
    RISK_SEGMENTS.find((s) => normalizedScore <= s.end) ?? RISK_SEGMENTS[RISK_SEGMENTS.length - 1];
  const riskLevel = riskData?.risk_level ? String(riskData.risk_level).replace(/_/g, ' ') : activeSegment.label.toUpperCase();
  const accentColor = activeSegment.color;

  const subScores = riskData?.sub_scores || null;
  const displayScore = hasScore ? Math.round(animScore) : null;
  const needleDeg = (angleScale(hasScore ? animScore : 0) * 180) / Math.PI;

  const triggerDetails = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (onOpenDetails) onOpenDetails();
    else setShowDrawer(true);
  };

  return (
    <>
      <div
        className="risk-gauge-container dash-widget-card"
        style={{ '--w-accent': accentColor } as React.CSSProperties}
        onClick={() => triggerDetails()}
        role="region"
        aria-label="Portfolio Risk Index"
      >
        <div className="risk-gauge-head">
          <div className="risk-gauge-title-wrap">
            <span className="dash-widget-icon-badge">
              <ShieldAlert size={12} />
            </span>
            <h3 className="risk-gauge-heading">Portfolio Risk Index</h3>
          </div>
          <div className="risk-gauge-head-actions">
            <span className="dash-widget-pill mono">
              <span className="dash-live-dot" />
              DYNAMIC
            </span>
            <button
              type="button"
              className="risk-gauge-details-btn"
              onClick={triggerDetails}
            >
              Details <ChevronRight size={11} />
            </button>
          </div>
        </div>

        {/* Precision Non-Overlapping Dial Visual */}
        <div className="risk-dial-stage">
          <svg
            viewBox="0 0 280 154"
            className="risk-dial-svg"
            aria-label={`Portfolio risk score ${displayScore ?? '--'} out of 100 (${riskLevel})`}
          >
            <defs>
              <linearGradient
                id="riskDialProgressGrad"
                gradientUnits="userSpaceOnUse"
                x1="-91"
                y1="0"
                x2="91"
                y2="0"
              >
                <stop offset="0%" stopColor="#10b981" />
                <stop offset="40%" stopColor="#06b6d4" />
                <stop offset="72%" stopColor="#f59e0b" />
                <stop offset="100%" stopColor="#f43f5e" />
              </linearGradient>
              <filter id="riskBeadGlow" x="-40%" y="-40%" width="180%" height="180%">
                <feDropShadow dx="0" dy="0" stdDeviation="2.5" floodColor={accentColor} floodOpacity="0.65" />
              </filter>
            </defs>

            <g transform="translate(140, 126)">
              {/* Inner instrument calibration ring */}
              <path
                d="M -70 0 A 70 70 0 0 1 70 0"
                fill="none"
                stroke="var(--border-subtle)"
                strokeWidth="1.2"
                strokeDasharray="2 3"
              />

              {/* Outer minor & major ticks strictly outside arc */}
              {MINOR_TICKS.map((t) => {
                const isMajor = MAJOR_TICKS.includes(t);
                const rad = angleScale(t) - Math.PI / 2;
                const r1 = 94;
                const r2 = isMajor ? 101 : 98;
                return (
                  <line
                    key={t}
                    x1={r1 * Math.cos(rad)}
                    y1={r1 * Math.sin(rad)}
                    x2={r2 * Math.cos(rad)}
                    y2={r2 * Math.sin(rad)}
                    stroke="var(--text-muted)"
                    strokeWidth={isMajor ? 1.5 : 1}
                    strokeOpacity={isMajor ? 0.75 : 0.35}
                    strokeLinecap="round"
                  />
                );
              })}

              {/* Numeric scale markings placed clear of outer ticks */}
              {MAJOR_TICKS.map((t) => {
                const rad = angleScale(t) - Math.PI / 2;
                const rx = 113 * Math.cos(rad);
                const ry = 113 * Math.sin(rad);
                return (
                  <text
                    key={`lbl-${t}`}
                    x={rx}
                    y={ry}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fill="var(--text-muted)"
                    fontSize="9"
                    fontWeight="700"
                    className="risk-dial-scale-lbl"
                  >
                    {t}
                  </text>
                );
              })}

              {/* Segmented zone track background */}
              {segments.map((seg) => (
                <path
                  key={seg.label}
                  d={seg.path}
                  fill={seg.color}
                  fillOpacity={0.2}
                >
                  <title>{`${seg.label} (${seg.start}–${seg.end})`}</title>
                </path>
              ))}

              {/* Active luminous gradient fill arc up to live score */}
              {progressPath && (
                <path
                  d={progressPath}
                  fill="url(#riskDialProgressGrad)"
                  fillOpacity={0.95}
                />
              )}

              {/* Vernier Caliper Needle & Jewel Bead riding strictly on track zone (r=72..103) */}
              {hasScore && (
                <g transform={`rotate(${needleDeg})`}>
                  <polygon
                    points="-4,-104 4,-104 0,-94"
                    fill={accentColor}
                  />
                  <line
                    x1="0"
                    y1="-71"
                    x2="0"
                    y2="-76"
                    stroke={accentColor}
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  <circle
                    cx={0}
                    cy={-83}
                    r={5.5}
                    fill={accentColor}
                    stroke="var(--bg-card)"
                    strokeWidth={2.2}
                    filter="url(#riskBeadGlow)"
                  />
                </g>
              )}

              {/* Unobstructed Digital Score centered inside clear inner well (r < 68) */}
              <text
                x="0"
                y="-19"
                textAnchor="middle"
                fill={hasScore ? accentColor : 'var(--text-muted)'}
                fontSize="31"
                fontWeight="800"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {displayScore !== null ? displayScore : '--'}
                <tspan fontSize="12" fontWeight="600" fill="var(--text-muted)" dx="2">
                  / 100
                </tspan>
              </text>
            </g>
          </svg>

          {/* Classification & Scale Anchors cleanly positioned in flow BELOW the SVG dial */}
          <div className="risk-dial-status-strip">
            <span className="risk-dial-anchor">0 Safe</span>
            <span
              className="risk-dial-level-pill"
              style={{
                color: accentColor,
                background: `color-mix(in srgb, ${accentColor} 14%, transparent)`,
                borderColor: `color-mix(in srgb, ${accentColor} 35%, transparent)`,
              }}
            >
              {hasScore ? riskLevel : 'UNAVAILABLE'}
            </span>
            <span className="risk-dial-anchor">100 Aggr</span>
          </div>
        </div>

        {/* 4 Colourful Sub-Score Pills with Micro Contribution Bars */}
        <div className="risk-subscore-grid">
          {SUB_METRIC_SPEC.map((spec) => {
            const rawVal = subScores ? Number(subScores[spec.key]) : null;
            const valOk = rawVal !== null && Number.isFinite(rawVal);
            const pctFill = valOk ? Math.min(100, Math.max(0, (rawVal / spec.max) * 100)) : 0;
            return (
              <div
                key={spec.key}
                className="risk-subscore-card"
                style={{ '--sub-accent': spec.color } as React.CSSProperties}
              >
                <div className="risk-subscore-row">
                  <span className="risk-subscore-label">{spec.label}</span>
                  <span className="mono risk-subscore-val">
                    {valOk ? `${rawVal.toFixed(rawVal % 1 === 0 ? 0 : 1)}%` : '--'}
                  </span>
                </div>
                <div className="risk-subscore-track">
                  <div
                    className="risk-subscore-fill dash-bar-shimmer"
                    style={{ width: `${Math.max(valOk && rawVal > 0 ? 6 : 0, pctFill)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Action Button */}
        <button
          type="button"
          className="risk-gauge-cta-btn"
          onClick={triggerDetails}
        >
          <ShieldAlert size={13} /> View Risk Matrix &amp; Audit Breakdown <ChevronRight size={13} />
        </button>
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
                <div style={{ fontSize: '22px', fontWeight: '900', color: accentColor }}>{riskLevel} ({normalizedScore}/100)</div>
              </div>
              <span className="badge badge-warning" style={{ fontSize: '12px', padding: '6px 12px' }}>
                {normalizedScore <= 25 ? 'LOW VOLATILITY' : normalizedScore <= 50 ? 'BALANCED GROWTH' : 'HIGH EQUITY ALLOCATION'}
              </span>
            </div>

            {/* Risk Factor Sub-Scores List */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '20px' }}>
              <div style={{ background: 'rgba(255,255,255,0.03)', padding: '12px 16px', borderRadius: '8px', border: '1px solid var(--glass-border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '4px' }}>
                  <span><strong>1. Industry Sector Concentration</strong> (Max 20)</span>
                  <strong className="mono" style={{ color: 'var(--accent-amber)' }}>
                    {subScores?.sector_concentration != null ? `${subScores.sector_concentration} / 20 pts` : '--'}
                  </strong>
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  Top sector weight: {riskData?.top_sector_pct != null ? `${riskData.top_sector_pct}%` : '--'}
                </div>
              </div>

              <div style={{ background: 'rgba(255,255,255,0.03)', padding: '12px 16px', borderRadius: '8px', border: '1px solid var(--glass-border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '4px' }}>
                  <span><strong>2. Single Stock Concentration</strong> (Max 20)</span>
                  <strong className="mono" style={{ color: 'var(--accent-cyan)' }}>
                    {subScores?.stock_concentration != null ? `${subScores.stock_concentration} / 20 pts` : '--'}
                  </strong>
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  Largest position weight: {riskData?.max_stock_pct != null ? `${riskData.max_stock_pct}%` : '--'}
                </div>
              </div>

              <div style={{ background: 'rgba(255,255,255,0.03)', padding: '12px 16px', borderRadius: '8px', border: '1px solid var(--glass-border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '4px' }}>
                  <span><strong>3. Asset Class Volatility (Equity Ratio)</strong> (Max 20)</span>
                  <strong className="mono" style={{ color: 'var(--accent-lime)' }}>
                    {subScores?.asset_volatility != null ? `${subScores.asset_volatility} / 20 pts` : '--'}
                  </strong>
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  Direct Equity exposure: {riskData?.equity_ratio_pct != null ? `${riskData.equity_ratio_pct}%` : '--'}
                </div>
              </div>

              <div style={{ background: 'rgba(255,255,255,0.03)', padding: '12px 16px', borderRadius: '8px', border: '1px solid var(--glass-border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '4px' }}>
                  <span><strong>4. Open Leverage &amp; Used Margin</strong> (Max 15)</span>
                  <strong className="mono" style={{ color: 'var(--accent-violet)' }}>
                    {subScores?.leverage_margin != null ? `${subScores.leverage_margin} / 15 pts` : '--'}
                  </strong>
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  Active derivative open positions: {riskData?.positions_count ?? 0}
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
