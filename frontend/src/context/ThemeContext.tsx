import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { syncPreferenceKey } from '../utils/preferencesSync';

export type ThemeMode = 'dusk' | 'zen' | 'light';

export interface ThemeOption {
  id: ThemeMode;
  name: string;
  designSystem: string;
  principles: string[];
  tag: string;
  badge?: string;
  description: string;
  primaryAccent: string;
  fontDisplay: string;
  fontBody: string;
  fontMono: string;
  fontPairing: string;
  geometry?: string;
  borderStyle?: string;
  sparkline?: number[];
  palette: {
    bg: string;
    surface: string;
    accent: string;
    accent2?: string;
    profit: string;
    loss: string;
  };
  sampleText: string;
}

interface ThemeContextType {
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  themeConfig: ThemeOption;
  allThemes: ThemeOption[];
}

export const THEME_DETAILS: Record<ThemeMode, ThemeOption> = {
  dusk: {
    id: 'dusk',
    name: 'Linear Midnight Amber',
    designSystem: 'Cosmic Indigo & Sovereign Amber System',
    principles: ['Midnight Indigo Tiers', 'Sovereign Amber Signals', 'Hairline Grid'],
    tag: 'LINEAR',
    badge: 'ALGO DESK',
    description: 'Deep midnight-indigo tiers paired with Sovereign Amber action chrome, crisp lavender typography, and precision hairline framing.',
    primaryAccent: '#f59e0b',
    fontDisplay: '"Outfit", "Wix Madefor Display", sans-serif',
    fontBody: '"Wix Madefor Text", sans-serif',
    fontMono: '"JetBrains Mono", monospace',
    fontPairing: 'Outfit + JetBrains Mono',
    geometry: '8px Precision Radii',
    borderStyle: 'Hairline 1px Midnight Indigo',
    sparkline: [20, 24, 22, 30, 28, 38, 42, 40, 52],
    palette: {
      bg: '#111322',
      surface: '#191c33',
      accent: '#f59e0b',
      accent2: '#93a8e8',
      profit: '#34d399',
      loss: '#fb7185'
    },
    sampleText: '₹54.49L +18.4%'
  },
  zen: {
    id: 'zen',
    name: 'Apple Liquid Glass',
    designSystem: 'Translucent Frost & Specular Glass System',
    principles: ['Backdrop Frost Blur', 'Specular Rim Catchlights', 'SF Pro Optical'],
    tag: 'APPLE GLASS',
    badge: 'GLASSMORPHIC',
    description: 'True liquid glassmorphism over deep ambient obsidian: frosted translucent surfaces, specular catchlights, glacier sky frost, and SF Pro typography.',
    primaryAccent: '#5ac8fa',
    fontDisplay: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro", "Helvetica Neue", sans-serif',
    fontBody: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro", "Helvetica Neue", sans-serif',
    fontMono: '"SF Mono", "JetBrains Mono", Menlo, monospace',
    fontPairing: 'SF Pro Display + SF Mono',
    geometry: '16px Translucent Squircle',
    borderStyle: 'Specular Frost Hairline 1px',
    sparkline: [18, 24, 22, 32, 35, 42, 45, 48, 56],
    palette: {
      bg: '#060911',
      surface: '#141c2c',
      accent: '#5ac8fa',
      accent2: '#64d2ff',
      profit: '#30d158',
      loss: '#ff453a'
    },
    sampleText: '₹54.49L +18.4%'
  },
  light: {
    id: 'light',
    name: 'FT Vellum & Claret',
    designSystem: 'Broadsheet Newspaper & Statutory Print System',
    principles: ['Newsreader Broadsheet', 'FT Vellum & Claret', 'Tabular Market Ink'],
    tag: 'FT PRESS',
    badge: 'BROADSHEET',
    description: 'Financial-Times cotton vellum canvas paired with Imperial Claret accents, Newsreader broadsheet serif typography, and tabular ledger print rules.',
    primaryAccent: '#7c1d26',
    fontDisplay: '"Newsreader", "Charter", "Georgia", serif',
    fontBody: '"Newsreader", "Charter", "Georgia", serif',
    fontMono: '"JetBrains Mono", "SF Mono", monospace',
    fontPairing: 'Newsreader Serif + JetBrains Mono',
    geometry: '4px Print Ledger Rule',
    borderStyle: '2px Masthead Rule · 1px Ink',
    sparkline: [22, 26, 24, 34, 30, 42, 40, 46, 54],
    palette: {
      bg: '#f4ede2',
      surface: '#fbf8f2',
      accent: '#7c1d26',
      accent2: '#1f5c63',
      profit: '#1b6b47',
      loss: '#b42318'
    },
    sampleText: '₹54,49,000 +18.4%'
  }
};

export const ALL_THEMES: ThemeOption[] = Object.values(THEME_DETAILS);

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('vaultra_theme');
    if (saved === 'holographic' || saved === 'cyberpunk' || saved === 'swiss' || saved === 'financial') return 'light';
    if (saved === 'bloomberg') return 'dusk';
    if (saved && saved in THEME_DETAILS) return saved as ThemeMode;
    return 'dusk';
  });

  const syncColorScheme = (themeMode: ThemeMode) => {
    const scheme = themeMode === 'light' ? 'light' : 'dark';
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) {
      meta.setAttribute('content', scheme);
    }
    ALL_THEMES.forEach(t => document.documentElement.classList.remove(`theme-${t.id}`));
    document.documentElement.classList.add(`theme-${themeMode}`);
  };

  const setTheme = useCallback((newTheme: ThemeMode) => {
    setThemeState(newTheme);
    localStorage.setItem('vaultra_theme', newTheme);
    syncPreferenceKey('vaultra_theme', newTheme);
    document.documentElement.setAttribute('data-theme', newTheme);
    syncColorScheme(newTheme);
  }, []);

  useEffect(() => {
    const onHydrated = (e: Event) => {
      const remoteTheme = (e as CustomEvent)?.detail?.vaultra_theme;
      if (remoteTheme === 'bloomberg') {
        setThemeState('dusk');
      } else if (remoteTheme === 'swiss' || remoteTheme === 'financial') {
        setThemeState('light');
      } else if (remoteTheme && remoteTheme in THEME_DETAILS) {
        setThemeState(remoteTheme as ThemeMode);
      }
    };
    window.addEventListener('vaultra-preferences-hydrated', onHydrated);
    return () => window.removeEventListener('vaultra-preferences-hydrated', onHydrated);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    syncColorScheme(theme);
  }, [theme]);

  const value = useMemo(
    () => ({ theme, setTheme, themeConfig: THEME_DETAILS[theme], allThemes: ALL_THEMES }),
    [theme, setTheme]
  );

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};
