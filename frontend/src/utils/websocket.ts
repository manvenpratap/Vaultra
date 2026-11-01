import { Quote } from '../types';
import { Capacitor } from '@capacitor/core';

type Listener = (data: any) => void;

function getWsUrl(): string {
  const custom = typeof window !== 'undefined' ? localStorage.getItem('multitrader_api_base') : null;
  if (custom) {
    const clean = custom.replace(/^http/, 'ws').replace(/\/$/, '');
    return `${clean}/ws`;
  }

  if (typeof window !== 'undefined' && Capacitor.isNativePlatform()) {
    const platform = Capacitor.getPlatform();
    if (platform === 'android') {
      return 'ws://10.0.2.2:8001/ws';
    }
    return 'ws://127.0.0.1:8001/ws';
  }

  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}

class WebSocketManager {
  private ws: WebSocket | null = null;
  private listeners: Set<Listener> = new Set();
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private isConnecting = false;
  public marketData: Record<string, Quote> = {};
  public isConnected = false;
  public lastMTM: {
    total_value: number;
    equity_value?: number;
    unrealized_pnl: number;
    pnl_pct: number;
    active_vaults?: number;
    timestamp: string;
  } | null = null;

  constructor() {
    // Singleton
  }

  public connect() {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    if (this.isConnecting) return;

    this.isConnecting = true;
    try {
      this.ws = new WebSocket(getWsUrl());

      this.ws.onopen = () => {
        this.isConnected = true;
        this.isConnecting = false;
        this.notifyListeners({ type: 'status', connected: true });
      };

      this.ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          
          if (payload.type === 'mtm_update' && payload.data) {
            this.lastMTM = payload.data;
            this.notifyListeners({ type: 'mtm_update', mtm: payload.data });
          } else if (payload.type === 'ticks' && Array.isArray(payload.data)) {
            const updatedQuotes: Record<string, Quote> = {};
            payload.data.forEach((tick: { symbol: string; ltp: number }) => {
              const existing = this.marketData[tick.symbol] || {
                symbol: tick.symbol,
                ltp: tick.ltp,
                open: tick.ltp,
                high: tick.ltp,
                low: tick.ltp,
                close: tick.ltp,
                volume: 10000,
                changePct: 0
              };
              const changePct = existing.close ? ((tick.ltp - existing.close) / existing.close) * 100 : 0;
              const newQuote: Quote = {
                ...existing,
                ltp: tick.ltp,
                high: Math.max(existing.high, tick.ltp),
                low: Math.min(existing.low, tick.ltp),
                changePct: Number(changePct.toFixed(2))
              };
              this.marketData[tick.symbol] = newQuote;
              updatedQuotes[tick.symbol] = newQuote;
            });
            this.notifyListeners({ type: 'ticks', quotes: updatedQuotes });
          } else {
            this.notifyListeners(payload);
          }
        } catch (err) {
          // Silent catch for message parsing
        }
      };

      this.ws.onclose = () => {
        this.isConnected = false;
        this.isConnecting = false;
        this.notifyListeners({ type: 'status', connected: false });
        this.scheduleReconnect();
      };

      this.ws.onerror = () => {
        this.isConnected = false;
        this.isConnecting = false;
      };
    } catch (err) {
      this.isConnecting = false;
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect() {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => {
      this.connect();
    }, 5000);
  }

  public subscribe(listener: Listener) {
    this.listeners.add(listener);
    if (!this.ws || this.ws.readyState === WebSocket.CLOSED) {
      this.connect();
    }
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notifyListeners(data: any) {
    this.listeners.forEach(l => l(data));
  }
}

export const wsManager = new WebSocketManager();
