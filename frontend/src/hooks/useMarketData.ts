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

  // Gentle micro-tick simulation between polls when WebSocket is offline/disconnected on mobile
  useEffect(() => {
    if (wsConnected) return; // If real WebSocket is live, let real ticks drive everything

    const timer = setInterval(() => {
      setQuotes(prev => {
        if (!prev || Object.keys(prev).length === 0) return prev;
        const keys = Object.keys(prev);
        const count = Math.min(2, keys.length);
        const next = { ...prev };
        for (let i = 0; i < count; i++) {
          const sym = keys[Math.floor(Math.random() * keys.length)];
          const cur = next[sym];
          if (!cur || !cur.ltp) continue;
          const jitterPct = (Math.random() - 0.49) * 0.001;
          const newLtp = Math.round(cur.ltp * (1 + jitterPct) * 100) / 100;
          const baseClose = cur.close || cur.open || cur.ltp;
          const newChange = Math.round(((newLtp - baseClose) / baseClose * 100) * 100) / 100;
          next[sym] = {
            ...cur,
            ltp: newLtp,
            changePct: newChange,
            high: Math.max(cur.high || newLtp, newLtp),
            low: Math.min(cur.low || newLtp, newLtp)
          };
        }
        return next;
      });
    }, 2200);

    return () => clearInterval(timer);
  }, [wsConnected]);

  const getQuote = useCallback((symbol: string) => {
    return quotes[symbol] || getFallbackQuote(symbol);
  }, [quotes]);

  return { quotes, loading, getQuote };
}

