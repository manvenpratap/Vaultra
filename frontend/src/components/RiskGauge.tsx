import './RiskGauge.css';

interface RiskGaugeProps {
  score: number; // 0 to 100
}

export function RiskGauge({ score }: RiskGaugeProps) {
  const normalizedScore = Math.max(0, Math.min(100, score));
  const rotation = (normalizedScore / 100) * 180;
  
  let riskLevel = 'Low';
  let color = 'var(--profit-green)';
  if (normalizedScore > 30) { riskLevel = 'Moderate'; color = '#ffab00'; }
  if (normalizedScore > 60) { riskLevel = 'High'; color = 'var(--loss-red)'; }
  if (normalizedScore > 85) { riskLevel = 'Extreme'; color = '#d50000'; }

  return (
    <div className="risk-gauge-container glass-card">
      <h3 className="gauge-title">Portfolio Risk Score</h3>
      <div className="gauge-wrapper">
        <div className="gauge-bg"></div>
        <div 
          className="gauge-fill" 
          style={{ transform: `rotate(${rotation}deg)` }}
        ></div>
        <div className="gauge-cover">
          <div className="gauge-score mono" style={{ color }}>{normalizedScore}</div>
          <div className="gauge-level">{riskLevel}</div>
        </div>
      </div>
      <div className="gauge-labels">
        <span>0</span>
        <span>100</span>
      </div>
    </div>
  );
}
