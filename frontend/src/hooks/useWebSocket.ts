import { useState, useEffect, useRef } from 'react';
import { Quote } from '../types';
import { wsManager, WebSocketConnectionState } from '../utils/websocket';

interface WebSocketState {
  connected: boolean;
  connectionState: WebSocketConnectionState;
  lastTick: Date | null;
  marketData: Record<string, Quote>;
}

export function useWebSocket() {
  const [state, setState] = useState<WebSocketState>({
    connected: wsManager.isConnected,
    connectionState: wsManager.state,
    lastTick: null,
    marketData: wsManager.marketData
  });
  const pendingQuotesRef = useRef<Record<string, Quote> | null>(null);
  const flushTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const flush = () => {
      flushTimerRef.current = null;
      const batch = pendingQuotesRef.current;
      pendingQuotesRef.current = null;
      if (!batch) return;
      setState(s => ({
        ...s,
        lastTick: new Date(),
        marketData: { ...s.marketData, ...batch }
      }));
    };

    const unsubscribe = wsManager.subscribe((msg) => {
      if (msg.type === 'status') {
        setState(s => ({ 
          ...s, 
          connected: msg.connected,
          connectionState: msg.state || (msg.connected ? 'CONNECTED' : 'DISCONNECTED')
        }));
      } else if (msg.type === 'ticks' && msg.quotes) {
        // Coalesce burst WebSocket tick frames into 200ms UI commits
        pendingQuotesRef.current = pendingQuotesRef.current
          ? { ...pendingQuotesRef.current, ...msg.quotes }
          : { ...msg.quotes };
        if (flushTimerRef.current === null) {
          flushTimerRef.current = window.setTimeout(flush, 200);
        }
      }
    });

    return () => {
      if (flushTimerRef.current !== null) {
        window.clearTimeout(flushTimerRef.current);
      }
      unsubscribe();
    };
  }, []);

  return state;
}
