import React, { createContext, useContext, useState, useEffect } from 'react';
import { syncPreferenceKey } from '../utils/preferencesSync';

export type ThemeMode = 'dusk' | 'swiss' | 'bloomberg' | 'zen' | 'light' | 'financial';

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
  bloomberg: {
    id: 'bloomberg',
    name: 'Bloomberg Professional',
    designSystem: 'Industrial Floor Terminal',
    principles: ['Strict 0px Geometry', 'IBM Plex Mono Everywhere', 'Phosphor Amber CRT'],
    tag: 'BLOOMBERG',
    badge: 'WALL STREET',
    description: 'Dense institutional financial terminal with strict 0px square geometry, CRT scanlines, and phosphor amber typography.',
    primaryAccent: '#ffb703',
    fontDisplay: "'IBM Plex Mono', monospace",
    fontBody: "'IBM Plex Mono', monospace",
    fontMono: "'IBM Plex Mono', monospace",
    fontPairing: 'IBM Plex Mono (Pure Terminal)',
    geometry: 'Strict 0px Razor Square',
    borderStyle: 'Solid Phosphor 1px',
    sparkline: [15, 18, 25, 22, 35, 30, 44, 48, 55],
    palette: {
      bg: '#020408',
      surface: '#0b101b',
      accent: '#ffb703',
      accent2: '#fb8500',
      profit: '#00ff66',
      loss: '#ff3333'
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
  swiss: {
    id: 'swiss',
    name: 'Swiss International Style',
    designSystem: 'International Typographic Style',
    principles: ['Mathematical 12-Col Grid', 'Helvetica Neue Typography', 'Zero Gradients & Shadows'],
    tag: 'SWISS STYLE',
    badge: '1950s ZURICH',
    description: 'Rooted in the 1950s Swiss International Style: extreme clarity, mathematical precision, sans-serif typography, generous white space, thin 2px black top rules, and subtle 200ms hovers.',
    primaryAccent: '#000000',
    fontDisplay: '"Helvetica Neue", Helvetica, Arial, sans-serif',
    fontBody: '"Helvetica Neue", Helvetica, Arial, sans-serif',
    fontMono: '"JetBrains Mono", monospace',
    fontPairing: 'Helvetica Neue + JetBrains Mono',
    geometry: 'Strict 0px Grid (No Radii)',
    borderStyle: '2px Black Top Rule',
    sparkline: [25, 20, 32, 28, 44, 40, 52, 48, 65],
    palette: {
      bg: '#FFFFFF',
      surface: '#FFFFFF',
      accent: '#000000',
      accent2: '#B38B6D',
      profit: '#15803d',
      loss: '#b91c1c'
    },
    sampleText: '₹54.49L +18.4%'
  },
  light: {
    id: 'light',
    name: 'Editorial Daylight',
    designSystem: 'Executive Print & Statutory Audit',
    principles: ['Ivory Paper Ground', 'Deep Navy Ink', 'Royal Cobalt Accents'],
    tag: 'EDITORIAL',
    badge: 'AUDIT PRINT',
    description: 'Pristine daylight executive publication system with clean white paper surfaces, deep navy ink, and royal cobalt blue accents for statutory reporting.',
    primaryAccent: '#1d4ed8',
    fontDisplay: '"Wix Madefor Display", Georgia, serif',
    fontBody: '"Wix Madefor Text", sans-serif',
    fontMono: '"JetBrains Mono", monospace',
    fontPairing: 'Wix Madefor + JetBrains Mono',
    geometry: '12px Smooth Paper Radius',
    borderStyle: 'Subtle Slate 1px Border',
    sparkline: [22, 26, 24, 34, 30, 42, 40, 46, 54],
    palette: {
      bg: '#f8fafc',
      surface: '#ffffff',
      accent: '#1d4ed8',
      accent2: '#0f172a',
      profit: '#047857',
      loss: '#b91c1c'
    },
    sampleText: '₹54.49L +18.4%'
  },
  financial: {
    id: 'financial',
    name: 'Financial Statement & CFO',
    designSystem: 'Financial Dashboard & Statement System',
    principles: ['Accounting Standards', 'Tabular Monospace Numerics', 'Budget Variance & Waterfall'],
    tag: 'FINANCIAL',
    badge: 'CFO DESK',
    description: 'Purpose-built for financial data with accounting number formatting, tabular figures, budget variance, and cash-flow waterfall visualizations.',
    primaryAccent: '#059669',
    fontDisplay: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    fontBody: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    fontMono: '"JetBrains Mono", "SF Mono", monospace',
    fontPairing: 'System Sans + Tabular Monospace',
    geometry: '4px Crisp Ledger Radius',
    borderStyle: '1px Accounting Grid #E5E7EB',
    sparkline: [22, 28, 25, 34, 32, 45, 40, 52, 60],
    palette: {
      bg: '#FFFFFF',
      surface: '#FFFFFF',
      accent: '#059669',
      accent2: '#2563EB',
      profit: '#059669',
      loss: '#DC2626'
    },
    sampleText: '₹54,49,000 (₹12,400) 2.4% F'
  }
};

export const ALL_THEMES: ThemeOption[] = Object.values(THEME_DETAILS);

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('vaultra_theme');
    if (saved === 'holographic' || saved === 'cyberpunk') return 'swiss';
    if (saved && saved in THEME_DETAILS) return saved as ThemeMode;
    return 'dusk';
  });

  const syncColorScheme = (themeMode: ThemeMode) => {
    const scheme = themeMode === 'light' || themeMode === 'swiss' || themeMode === 'financial' ? 'light' : 'dark';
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
      if (remoteTheme && remoteTheme in THEME_DETAILS) {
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
