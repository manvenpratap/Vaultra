import { useState, useEffect, useCallback } from 'react';
import { Quote } from '../types';
import { fetchQuotes } from '../utils/api';
import { useWebSocket } from './useWebSocket';

export function useMarketData(symbols: string[] = []) {
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const [loading, setLoading] = useState(false);
  const { marketData: wsMarketData } = useWebSocket();

  const symbolsKey = symbols.join(',');

  useEffect(() => {
    async function initQuotes() {
      if (!symbolsKey) return;
      setLoading(true);
      try {
        const symbolList = symbolsKey.split(',');
        const initialQuotes = await fetchQuotes(symbolList);
        const quotesMap = initialQuotes.reduce((acc, q) => {
          acc[q.symbol] = q;
          return acc;
        }, {} as Record<string, Quote>);
        setQuotes(prev => ({ ...prev, ...quotesMap }));
      } catch (err) {
        console.error('Failed to fetch initial quotes', err);
      } finally {
        setLoading(false);
      }
    }
    
    initQuotes();
  }, [symbolsKey]);

  // Merge WebSocket updates
  useEffect(() => {
    if (wsMarketData && Object.keys(wsMarketData).length > 0) {
      setQuotes(prev => ({ ...prev, ...wsMarketData }));
    }
  }, [wsMarketData]);

  const getQuote = useCallback((symbol: string) => {
    return quotes[symbol];
  }, [quotes]);

  return { quotes, loading, getQuote };
}
