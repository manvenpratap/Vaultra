import { Sparkles } from 'lucide-react';
import './AISignalCard.css';

export function AISignalCard() {
  return (
    <div className="ai-signal-card glass-card">
      <div className="ai-content">
        <div className="icon-wrapper">
          <Sparkles className="ai-icon" size={48} />
        </div>
        <h2>AI Trading Signals</h2>
        <p className="phase-text">Coming in Phase 2</p>
        <p className="subtext">Powered by Google Gemini & Ollama</p>
        
        <div className="features-preview">
          <span className="badge badge-success">Pattern Recognition</span>
          <span className="badge badge-warning">Sentiment Analysis</span>
          <span className="badge badge-danger">Risk Assessment</span>
        </div>
      </div>
    </div>
  );
}
