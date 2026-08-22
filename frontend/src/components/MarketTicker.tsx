import { Quote } from '../types';
import { formatCurrency, formatPercent } from '../utils/formatters';
import { TrendingUp, TrendingDown } from 'lucide-react';
import './MarketTicker.css';

interface MarketTickerProps {
  quotes: Record<string, Quote>;
}

export function MarketTicker({ quotes }: MarketTickerProps) {
  const quoteList = Object.values(quotes);
  
  if (quoteList.length === 0) return null;

  // Duplicate for smooth infinite scroll
  const displayQuotes = [...quoteList, ...quoteList, ...quoteList, ...quoteList];

  return (
    <div className="ticker-container">
      <div className="ticker-badge">
        <span className="ticker-pulse-dot" />
        <span className="ticker-badge-text">LIVE</span>
      </div>
      <div className="ticker-fade-left" />
      <div className="ticker-track">
        <div className="ticker-scroll">
          {displayQuotes.map((q, i) => {
            if (!q) return null;
            const changePct = q.changePct || 0;
            const isUp = changePct >= 0;
            const colorClass = isUp ? 'profit' : 'loss';
            const Icon = isUp ? TrendingUp : TrendingDown;

            return (
              <div key={`${q.symbol || 'sym'}-${i}`} className="ticker-item">
                <span className="ticker-symbol">{q.symbol}</span>
                <span className="ticker-price mono">
                  {formatCurrency(q.ltp || 0)}
                </span>
                <span className={`ticker-change mono ${colorClass}`}>
                  <Icon size={12} className="ticker-icon" />
                  {formatPercent(changePct)}
                </span>
              </div>
            );
          })}
        </div>
      </div>
      <div className="ticker-fade-right" />
    </div>
  );
}
