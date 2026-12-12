import { Quote } from '../types';
import { Capacitor } from '@capacitor/core';

type Listener = (data: any) => void;

import { getLanPairToken, isAndroidStandaloneMode, waitForNativeBackendReady } from './api';

function withPairToken(wsUrl: string): string {
  const token = getLanPairToken();
  if (!token) return wsUrl;
  const sep = wsUrl.includes('?') ? '&' : '?';
  return `${wsUrl}${sep}pair_token=${encodeURIComponent(token)}`;
}

function getWsUrl(): string {
  if (typeof window !== 'undefined' && isAndroidStandaloneMode()) {
    return 'ws://127.0.0.1:8001/ws';
  }

  const custom = typeof window !== 'undefined' ? localStorage.getItem('multitrader_api_base') : null;
  if (custom) {
    try {
      const parsed = new URL(custom);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        const wsProto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
        const basePath = parsed.pathname.replace(/\/$/, '');
        return withPairToken(`${wsProto}//${parsed.host}${basePath}/ws`);
      }
    } catch {
      // Ignore malformed multitrader_api_base override and fall back safely
    }
  }

  if (typeof window !== 'undefined' && Capacitor.isNativePlatform()) {
    return withPairToken('ws://127.0.0.1:8001/ws');
  }

  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return withPairToken(`${protocol}//${window.location.host}/ws`);
}

export type WebSocketConnectionState = 'DISCONNECTED' | 'CONNECTING' | 'CONNECTED' | 'RECONNECTING';

class WebSocketManager {
  private ws: WebSocket | null = null;
  private listeners: Set<Listener> = new Set();
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempts = 0;
  public state: WebSocketConnectionState = 'DISCONNECTED';
  public marketData: Record<string, Quote> = {};
  public lastSorTelemetry: any | null = null;
  private activeSorSubscription: any | null = null;
  public lastMTM: {
    total_value: number;
    equity_value?: number;
    unrealized_pnl: number;
    pnl_pct: number;
    active_vaults?: number;
    timestamp: string;
  } | null = null;

  public get isConnected(): boolean {
    return this.state === 'CONNECTED';
  }

  constructor() {
    // Singleton
  }

  public send(data: any): boolean {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(typeof data === 'string' ? data : JSON.stringify(data));
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  public subscribeSOR(req: {
    symbol: string;
    quantity: number;
    transaction_type: 'BUY' | 'SELL';
    product: string;
    order_type: string;
    price?: number;
  }) {
    const payload = { type: 'sor_subscribe', ...req };
    this.activeSorSubscription = payload;
    this.send(payload);
  }

  public unsubscribeSOR() {
    this.activeSorSubscription = null;
    this.send({ type: 'sor_unsubscribe' });
  }

  public connect() {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    if (this.state === 'CONNECTING') return;

    this.state = 'CONNECTING';
    this.notifyListeners({ type: 'status', connected: false, state: this.state });

    if (isAndroidStandaloneMode()) {
      void waitForNativeBackendReady().then((ready) => {
        if (!ready) {
          this.state = 'DISCONNECTED';
          this.notifyListeners({ type: 'status', connected: false, state: 'DISCONNECTED' });
          this.scheduleReconnect();
          return;
        }
        this._openSocket();
      });
      return;
    }

    this._openSocket();
  }

  private _openSocket() {
    try {
      this.ws = new WebSocket(getWsUrl());

      this.ws.onopen = () => {
        this.state = 'CONNECTED';
        this.reconnectAttempts = 0;
        this.notifyListeners({ type: 'status', connected: true, state: this.state });
        if (this.activeSorSubscription) {
          this.send(this.activeSorSubscription);
        }
      };

      this.ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          
          if (payload.type === 'sor_telemetry' && payload.data) {
            this.lastSorTelemetry = payload.data;
            this.notifyListeners({ type: 'sor_telemetry', data: payload.data });
          } else if (payload.type === 'mtm_update' && payload.data) {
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
        this.transitionToReconnecting();
      };

      this.ws.onerror = () => {
        this.transitionToReconnecting();
      };
    } catch (err) {
      this.transitionToReconnecting();
    }
  }

  private transitionToReconnecting() {
    if (this.state === 'RECONNECTING') return;
    this.state = 'RECONNECTING';
    this.notifyListeners({ type: 'status', connected: false, state: this.state });
    this.scheduleReconnect();
  }

  private scheduleReconnect() {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectAttempts += 1;
    // Exponential backoff with jitter: 1.5s * 1.4^attempts (capped at 25s) + random jitter (0-500ms)
    const backoffMs = Math.min(25000, Math.floor(1500 * Math.pow(1.4, this.reconnectAttempts - 1))) + Math.floor(Math.random() * 500);
    this.reconnectTimer = setTimeout(() => {
      this.connect();
    }, backoffMs);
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
