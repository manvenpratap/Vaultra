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

  // Duplicate for seamless infinite marquee loop (0% to -50%)
  // If list is small, repeat 4 times so track never exposes empty space
  const baseList = quoteList.length < 6 ? [...quoteList, ...quoteList] : quoteList;
  const displayQuotes = [...baseList, ...baseList];

  // Dynamic calibrated duration: ~3.5 seconds per item (minimum 50s, maximum 120s)
  const durationSec = Math.max(50, Math.min(120, displayQuotes.length * 3.5));

  return (
    <div className="ticker-container">
      <div className="ticker-badge">
        <span className="ticker-pulse-dot" />
        <span className="ticker-badge-text">LIVE</span>
      </div>
      <div className="ticker-track">
        <div 
          className="ticker-scroll"
          style={{ animationDuration: `${durationSec}s` }}
        >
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
    </div>
  );
}
