import { useState, useMemo, useEffect } from 'react';
import { getApiBase } from '../../utils/api';
import { extractGraphemeInitial } from '../../utils/formatters';
import './InstrumentLogo.css';

export const INSTRUMENT_ICONS_KEY = 'multitrader_show_instrument_icons';

export function areInstrumentIconsEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  return localStorage.getItem(INSTRUMENT_ICONS_KEY) !== 'false';
}

export interface InstrumentLogoProps {
  symbol: string;
  name?: string;
  type?: 'equity' | 'fno' | 'mf' | 'index';
  size?: number;
}

const PALETTE = [
  '#0ea5e9',
  '#8b5cf6',
  '#10b981',
  '#f59e0b',
  '#ec4899',
  '#06b6d4',
  '#6366f1',
  '#14b8a6',
];

const fallbackLogoUrls = new Set<string>();

function cleanBaseSymbol(raw: string): string {
  let s = (raw || '').trim().toUpperCase();
  for (const suffix of ['.NS', '.BO', '-EQ', '-BE', '-BL', '-BZ']) {
    if (s.endsWith(suffix)) s = s.slice(0, -suffix.length);
  }
  const fno = s.match(/^([A-Z&-]+?)\d{2}(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC|\d{2})/);
  if (fno) s = fno[1];
  return s;
}

function getInitials(symbol: string, name?: string, type?: string): string {
  if (type === 'mf' && name) {
    const words = name.trim().split(/\s+/).filter(Boolean);
    if (words.length >= 2) {
      const a = extractGraphemeInitial(words[0], '');
      const b = extractGraphemeInitial(words[1], '');
      if (a && b) return `${a}${b}`;
    }
    if (words[0]) {
      return Array.from(words[0]).slice(0, 2).join('').toLocaleUpperCase();
    }
  }
  const clean = cleanBaseSymbol(symbol).replace(/[^A-Z0-9]/g, '');
  if (clean) return clean.slice(0, 2).toUpperCase();
  const rawChars = Array.from((symbol || '').trim()).slice(0, 2).join('').toLocaleUpperCase();
  return rawChars || 'EQ';
}

export function InstrumentLogo({ symbol, name = '', type = 'equity', size = 24 }: InstrumentLogoProps) {
  const [iconsEnabled, setIconsEnabled] = useState<boolean>(areInstrumentIconsEnabled);

  useEffect(() => {
    const syncVisibility = () => setIconsEnabled(areInstrumentIconsEnabled());
    window.addEventListener('vaultra-instrument-icons-changed', syncVisibility);
    window.addEventListener('vaultra-preferences-hydrated', syncVisibility);
    window.addEventListener('storage', syncVisibility);
    return () => {
      window.removeEventListener('vaultra-instrument-icons-changed', syncVisibility);
      window.removeEventListener('vaultra-preferences-hydrated', syncVisibility);
      window.removeEventListener('storage', syncVisibility);
    };
  }, []);

  const initials = useMemo(() => getInitials(symbol, name, type), [symbol, name, type]);
  const accentColor = useMemo(() => {
    const key = `${type}:${name || symbol}`.toUpperCase();
    let hash = 0;
    for (let i = 0; i < key.length; i++) {
      hash = (hash * 31 + key.charCodeAt(i)) | 0;
    }
    return PALETTE[Math.abs(hash) % PALETTE.length];
  }, [symbol, name, type]);

  const logoUrl = useMemo(() => {
    if (!symbol && !name) return '';
    const params = new URLSearchParams({
      symbol: symbol || name,
      type,
    });
    if (name) params.set('name', name);
    return `${getApiBase()}/market/logo?${params.toString()}`;
  }, [symbol, name, type]);

  const [imgFailed, setImgFailed] = useState<boolean>(() => !logoUrl || fallbackLogoUrls.has(logoUrl));

  useEffect(() => {
    setImgFailed(!logoUrl || fallbackLogoUrls.has(logoUrl));
  }, [logoUrl]);

  if (!iconsEnabled) return null;

  return (
    <span
      className="instrument-logo-wrap"
      style={{
        ['--logo-accent' as string]: accentColor,
        width: size,
        height: size,
        minWidth: size,
        borderColor: `${accentColor}38`,
        background: `${accentColor}16`,
        color: accentColor,
        fontSize: Math.max(9, Math.round(size * 0.38)),
      }}
      aria-hidden="true"
    >
      <span className="instrument-logo-initials mono">{initials}</span>
      {!imgFailed && logoUrl && (
        <img
          src={logoUrl}
          alt=""
          width={size}
          height={size}
          className="instrument-logo-img"
          loading="lazy"
          decoding="async"
          onLoad={(e) => {
            const img = e.currentTarget;
            if (img.naturalWidth < 40 || img.naturalHeight < 40) {
              fallbackLogoUrls.add(logoUrl);
              setImgFailed(true);
            }
          }}
          onError={() => {
            fallbackLogoUrls.add(logoUrl);
            setImgFailed(true);
          }}
        />
      )}
    </span>
  );
}
