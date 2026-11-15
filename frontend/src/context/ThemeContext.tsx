import React, { createContext, useContext, useState, useEffect } from 'react';

export type ThemeMode = 'dusk' | 'swiss' | 'bloomberg' | 'zen' | 'light';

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
    name: 'Nordic Wealth Vault',
    designSystem: 'Private Wealth & Asset Governance',
    principles: ['Deep Fjord Slate', 'Burnished Gold Accents', '10px Restrained Geometry'],
    tag: 'WEALTH VAULT',
    badge: 'FAMILY OFFICE',
    description: 'Nordic private wealth and multi-broker vault governance with deep fjord slate, burnished gold accents, and disciplined geometric restraint.',
    primaryAccent: '#d4af37',
    fontDisplay: "'Outfit', -apple-system, sans-serif",
    fontBody: "'Outfit', -apple-system, sans-serif",
    fontMono: "'JetBrains Mono', monospace",
    fontPairing: 'Outfit + JetBrains Mono',
    geometry: '10px Restrained Geometry',
    borderStyle: 'Solid Slate 1px Rule',
    sparkline: [18, 22, 28, 26, 32, 38, 36, 46, 50],
    palette: {
      bg: '#080e18',
      surface: '#101c30',
      accent: '#d4af37',
      accent2: '#0284c7',
      profit: '#10b981',
      loss: '#f43f5e'
    },
    sampleText: '₹54.49L +18.4%'
  },
  swiss: {
    id: 'swiss',
    name: 'Swiss Modernist Grid',
    designSystem: 'Swiss Typographic Grid System',
    principles: ['Mathematical 1px Grid', 'Space Grotesk Hierarchy', 'International Signal Vermilion'],
    tag: 'SWISS STYLE',
    badge: 'ZURICH GRID',
    description: 'Rigid mid-century Swiss modernist architecture with strict 1px modular grid rules, high-contrast grotesque type hierarchy, zero gradients, and international signal vermilion accents.',
    primaryAccent: '#e63946',
    fontDisplay: "'Space Grotesk', -apple-system, sans-serif",
    fontBody: "'Space Grotesk', -apple-system, sans-serif",
    fontMono: "'JetBrains Mono', monospace",
    fontPairing: 'Space Grotesk + JetBrains Mono',
    geometry: 'Strict 2px Architectural Micro-Chamfer',
    borderStyle: 'Solid 1px Carbon Hairline',
    sparkline: [25, 20, 32, 28, 44, 40, 52, 48, 65],
    palette: {
      bg: '#08090b',
      surface: '#121316',
      accent: '#e63946',
      accent2: '#ffffff',
      profit: '#00d68f',
      loss: '#e63946'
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
    const scheme = themeMode === 'light' ? 'light' : 'dark';
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) {
      meta.setAttribute('content', scheme);
    }
  };

  const setTheme = (newTheme: ThemeMode) => {
    setThemeState(newTheme);
    localStorage.setItem('vaultra_theme', newTheme);
    document.documentElement.setAttribute('data-theme', newTheme);
    syncColorScheme(newTheme);
  };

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
