import { useState, useEffect } from 'react';
import { wsManager } from '../utils/websocket';

export interface LiveMTMData {
  total_value: number;
  equity_value?: number;
  unrealized_pnl: number;
  pnl_pct: number;
  active_vaults?: number;
  timestamp: string;
}

export function useLiveMTM() {
  const [liveMTM, setLiveMTM] = useState<LiveMTMData | null>(wsManager.lastMTM);
  const [isConnected, setIsConnected] = useState<boolean>(wsManager.isConnected);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(
    wsManager.lastMTM ? new Date(wsManager.lastMTM.timestamp) : null
  );

  useEffect(() => {
    const unsubscribe = wsManager.subscribe((payload: any) => {
      if (payload.type === 'status') {
        setIsConnected(payload.connected);
      } else if (payload.type === 'mtm_update' && payload.mtm) {
        setLiveMTM(payload.mtm);
        setLastUpdated(new Date());
      }
    });

    return () => {
      unsubscribe();
    };
  }, []);

  return {
    liveMTM,
    isConnected,
    lastUpdated
  };
}

