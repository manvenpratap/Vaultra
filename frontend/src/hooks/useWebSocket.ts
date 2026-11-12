import { useState, useEffect } from 'react';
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

  useEffect(() => {
    const unsubscribe = wsManager.subscribe((msg) => {
      if (msg.type === 'status') {
        setState(s => ({ 
          ...s, 
          connected: msg.connected,
          connectionState: msg.state || (msg.connected ? 'CONNECTED' : 'DISCONNECTED')
        }));
      } else if (msg.type === 'ticks') {
        setState(s => ({
          ...s,
          lastTick: new Date(),
          marketData: { ...s.marketData, ...msg.quotes }
        }));
      }
    });

    return unsubscribe;
  }, []);

  return state;
}
