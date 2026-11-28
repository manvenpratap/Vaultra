import React, { createContext, useContext, useState, useEffect } from 'react';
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
    name: 'Linear Quant',
    designSystem: 'Quantitative Engineering System',
    principles: ['Hairline Borders', '8px Micro-Radii', 'Charcoal Graphite'],
    tag: 'LINEAR',
    badge: 'ALGO DESK',
    description: 'Silicon Valley quantitative engineering in charcoal graphite, hairline perimeter grid, and electric cyan/indigo signals.',
    primaryAccent: '#6366f1',
    fontDisplay: '"Wix Madefor Display", sans-serif',
    fontBody: '"Wix Madefor Text", sans-serif',
    fontMono: '"JetBrains Mono", monospace',
    fontPairing: 'Wix Madefor + JetBrains Mono',
    geometry: '8px Micro-Radii',
    borderStyle: 'Hairline 1px Obsidian',
    sparkline: [20, 24, 22, 30, 28, 38, 42, 40, 52],
    palette: {
      bg: '#0a0e17',
      surface: '#111726',
      accent: '#6366f1',
      accent2: '#06b6d4',
      profit: '#10b981',
      loss: '#f43f5e'
    },
    sampleText: '₹54.49L +18.4%'
  },
  zen: {
    id: 'zen',
    name: 'Apple Cupertino Vault',
    designSystem: 'Apple Human Interface & Liquid Glass System',
    principles: ['Liquid Specular Glass', 'SF Pro Optical Typography', 'Continuous Squircle Physics'],
    tag: 'APPLE HIG',
    badge: 'CUPERTINO',
    description: 'Apple Human Interface Guidelines translated for institutional wealth: deep space black, liquid glass materials, SF Pro optical typography, and continuous squircle physics.',
    primaryAccent: '#0a84ff',
    fontDisplay: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro", "Helvetica Neue", sans-serif',
    fontBody: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro", "Helvetica Neue", sans-serif',
    fontMono: '"SF Mono", "JetBrains Mono", Menlo, monospace',
    fontPairing: 'SF Pro Display + SF Mono',
    geometry: '16px Continuous Squircle',
    borderStyle: 'Liquid Specular Hairline 1px',
    sparkline: [18, 24, 22, 32, 35, 42, 45, 48, 56],
    palette: {
      bg: '#000000',
      surface: '#141416',
      accent: '#0a84ff',
      accent2: '#64d2ff',
      profit: '#30d158',
      loss: '#ff453a'
    },
    sampleText: '₹54.49L +18.4%'
  },
  light: {
    id: 'light',
    name: 'Editorial Daylight & CFO',
    designSystem: 'Editorial Print & Managerial Accounting',
    principles: ['Tabular Accounting Numerics', 'Ivory Paper & Hairlines', 'Royal Cobalt & Emerald'],
    tag: 'DAYLIGHT',
    badge: 'AUDIT & CFO',
    description: 'Pristine daylight executive & CFO reporting system combining clean paper surfaces, tabular accounting figures, and statutory financial statements.',
    primaryAccent: '#2563eb',
    fontDisplay: '"Wix Madefor Display", -apple-system, sans-serif',
    fontBody: '"Wix Madefor Text", -apple-system, sans-serif',
    fontMono: '"JetBrains Mono", "SF Mono", monospace',
    fontPairing: 'Wix Madefor + Tabular JetBrains Mono',
    geometry: '8px Crisp Ledger Radius',
    borderStyle: '1px Accounting Rule #E2E8F0',
    sparkline: [22, 26, 24, 34, 30, 42, 40, 46, 54],
    palette: {
      bg: '#f8fafc',
      surface: '#ffffff',
      accent: '#2563eb',
      accent2: '#059669',
      profit: '#059669',
      loss: '#dc2626'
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

  const setTheme = (newTheme: ThemeMode) => {
    setThemeState(newTheme);
    localStorage.setItem('vaultra_theme', newTheme);
    syncPreferenceKey('vaultra_theme', newTheme);
    document.documentElement.setAttribute('data-theme', newTheme);
    syncColorScheme(newTheme);
  };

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

  return (
    <ThemeContext.Provider value={{ theme, setTheme, themeConfig: THEME_DETAILS[theme], allThemes: ALL_THEMES }}>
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
