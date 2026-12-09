import { apiFetch } from './api';

const SYNCED_PREFIXES = ['vaultra_', 'multitrader_'];
const EXCLUDED_KEYS = new Set([
  'multitrader_api_base',
  'multitrader_last_synced',
  'multitrader_cached_accounts',
  'multitrader_cached_margins',
  'multitrader_cached_watchlists',
  'multitrader_direct_quotes_cache',
]);

const PROTO_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isSyncableKey(key: string): boolean {
  if (PROTO_KEYS.has(key) || EXCLUDED_KEYS.has(key)) return false;
  if (key.startsWith('multitrader_cached_') || key.startsWith('__')) return false;
  return SYNCED_PREFIXES.some(p => key.startsWith(p));
}

let pendingPatch: Record<string, string | null> = {};
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function flushPreferences() {
  flushTimer = null;
  const batch = pendingPatch;
  pendingPatch = {};
  if (Object.keys(batch).length === 0) return;
  apiFetch('/preferences/', {
    method: 'PATCH',
    body: JSON.stringify({ preferences: batch }),
  }).catch(() => {});
}

/** Queue a preference key update for debounced persistence to backend SQLite. */
export function syncPreferenceKey(key: string, value: string | null): void {
  if (typeof window === 'undefined' || !isSyncableKey(key)) return;
  pendingPatch[key] = value;
  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = setTimeout(flushPreferences, 250);
}

/**
 * Hydrate localStorage preferences from backend on app startup,
 * or seed backend from existing localStorage if backend store is empty.
 */
export async function hydratePreferencesFromBackend(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const res = await apiFetch<{ status: string; preferences: Record<string, any> }>('/preferences/');
    const remote = res?.preferences;
    if (!remote || typeof remote !== 'object') return;

    const remoteKeys = Object.keys(remote);
    if (remoteKeys.length === 0) {
      const seed: Record<string, string> = {};
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && isSyncableKey(k)) {
          const val = localStorage.getItem(k);
          if (val !== null) seed[k] = val;
        }
      }
      if (Object.keys(seed).length > 0) {
        await apiFetch('/preferences/', {
          method: 'PATCH',
          body: JSON.stringify({ preferences: seed }),
        }).catch(() => {});
      }
      return;
    }

    let updated = false;
    for (const [k, v] of Object.entries(remote)) {
      if (!Object.prototype.hasOwnProperty.call(remote, k) || !isSyncableKey(k) || v === null || v === undefined) continue;
      const strVal = String(v);
      if (localStorage.getItem(k) !== strVal) {
        localStorage.setItem(k, strVal);
        updated = true;
      }
    }
    if (updated) {
      window.dispatchEvent(new CustomEvent('vaultra-preferences-hydrated', { detail: remote }));
    }
  } catch {
    // Offline fallback: keep localStorage values
  }
}
