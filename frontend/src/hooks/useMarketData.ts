import { useState, useEffect, useCallback } from 'react';
import { Quote } from '../types';
import { fetchQuotes, getFallbackQuote } from '../utils/api';
import { useWebSocket } from './useWebSocket';

export function useMarketData(symbols: string[] = []) {
  const { marketData: wsMarketData, connected: wsConnected } = useWebSocket();
  const symbolsKey = symbols.join(',');

  // Initialize with fallback quotes immediately so tickers never start empty or null
  const [quotes, setQuotes] = useState<Record<string, Quote>>(() => {
    const initialMap: Record<string, Quote> = {};
    symbols.forEach(s => {
      initialMap[s] = getFallbackQuote(s);
    });
    return initialMap;
  });
  const [loading, setLoading] = useState(false);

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

  // Merge WebSocket updates when live
  useEffect(() => {
    if (wsMarketData && Object.keys(wsMarketData).length > 0) {
      setQuotes(prev => ({ ...prev, ...wsMarketData }));
    }
  }, [wsMarketData]);

  // When WebSocket is offline (e.g. mobile on cellular / outside home LAN), poll direct quotes every 5 seconds
  useEffect(() => {
    if (wsConnected || !symbolsKey) return;

    const pollInterval = setInterval(async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      try {
        const symbolList = symbolsKey.split(',').filter(Boolean);
        if (symbolList.length === 0) return;
        const freshQuotes = await fetchQuotes(symbolList);
        const map = freshQuotes.reduce((acc, q) => {
          if (q && q.symbol) acc[q.symbol.toUpperCase()] = q;
          return acc;
        }, {} as Record<string, Quote>);
        setQuotes(prev => ({ ...prev, ...map }));
      } catch (err) {
        console.warn('[MarketDataPoll] Background quote poll error:', err);
      }
    }, 5000);

    return () => clearInterval(pollInterval);
  }, [wsConnected, symbolsKey]);

  const getQuote = useCallback((symbol: string) => {
    return quotes[symbol] || getFallbackQuote(symbol);
  }, [quotes]);

  return { quotes, loading, getQuote };
}

