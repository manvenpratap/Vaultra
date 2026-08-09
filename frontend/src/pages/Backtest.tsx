import { Activity } from 'lucide-react';
import '../components/AISignalCard.css'; // Reuse CSS

export function Backtest() {
  return (
    <div className="page-container" style={{ height: 'calc(100vh - 120px)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ width: '100%', maxWidth: '800px' }}>
        <div className="ai-signal-card glass-card">
          <div className="ai-content">
            <div className="icon-wrapper" style={{ background: 'rgba(124, 77, 255, 0.1)' }}>
              <Activity style={{ color: 'var(--accent-purple)' }} size={48} />
            </div>
            <h2>Strategy Backtesting</h2>
            <p className="phase-text" style={{ background: 'linear-gradient(135deg, #7c4dff, #ff5252)' }}>Coming in Phase 3</p>
            <p className="subtext">VectorBT + Backtrader Integration</p>
            
            <div className="features-preview">
              <span className="badge" style={{ background: 'rgba(255,255,255,0.1)' }}>Historical Data</span>
              <span className="badge" style={{ background: 'rgba(255,255,255,0.1)' }}>Parameter Optimization</span>
              <span className="badge" style={{ background: 'rgba(255,255,255,0.1)' }}>Walk-Forward Analysis</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
