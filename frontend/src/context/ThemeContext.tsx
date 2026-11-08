import React, { createContext, useContext, useState, useEffect } from 'react';

export type ThemeMode = 'dusk' | 'cyberpunk' | 'bloomberg' | 'zen' | 'light';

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
    name: 'Linear Geist',
    designSystem: 'Developer Minimalist System',
    principles: ['Hairline Borders', '8px Micro-Radii', 'Charcoal Obsidian'],
    tag: 'LINEAR',
    badge: 'MINIMALIST DARK',
    description: 'Silicon Valley developer precision in charcoal graphite, hairline borders, and electric indigo signals.',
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
      accent2: '#f59e0b',
      profit: '#10b981',
      loss: '#f43f5e'
    },
    sampleText: '₹54.49L +18.4%'
  },
  bloomberg: {
    id: 'bloomberg',
    name: 'Bloomberg Professional',
    designSystem: 'Industrial Terminal System',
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
    name: 'Apple Cupertino HIG',
    designSystem: 'Spatial Glassmorphism System',
    principles: ['Frosted Acrylic Depth', 'Super-Ellipse Radii', 'Pill Action Switches'],
    tag: 'APPLE HIG',
    badge: 'SPATIAL LIQUID',
    description: 'macOS & visionOS spatial glassmorphism with frosted acrylic depth, super-ellipse radii, and pill controls.',
    primaryAccent: '#8b5cf6',
    fontDisplay: "'Outfit', -apple-system, sans-serif",
    fontBody: "'Outfit', -apple-system, sans-serif",
    fontMono: "'Fira Code', monospace",
    fontPairing: 'Outfit + Fira Code',
    geometry: '16px Super-Ellipse Radii',
    borderStyle: 'Frosted Glass 1.5px',
    sparkline: [18, 22, 28, 26, 32, 38, 36, 46, 50],
    palette: {
      bg: '#070c18',
      surface: '#101c36',
      accent: '#8b5cf6',
      accent2: '#38bdf8',
      profit: '#34d399',
      loss: '#fb7185'
    },
    sampleText: '₹54.49L +18.4%'
  },
  cyberpunk: {
    id: 'cyberpunk',
    name: 'Cyberpunk HUD',
    designSystem: 'Neo-Tokyo Tactical System',
    principles: ['Conic Perimeter Beams', 'Angular 6px Geometry', 'Hyper Neon Chromatics'],
    tag: 'CYBERPUNK',
    badge: 'NEON MATRIX',
    description: 'Tactical sci-fi mission control HUD with glowing laser perimeter beams, angular geometry, and hyper neon chromatic signals.',
    primaryAccent: '#01f4ff',
    fontDisplay: "'Syne', sans-serif",
    fontBody: "'Outfit', sans-serif",
    fontMono: "'JetBrains Mono', monospace",
    fontPairing: 'Syne + Outfit + JetBrains',
    geometry: '6px Tactical Chamfer',
    borderStyle: 'Neon Laser 1px Glow',
    sparkline: [12, 30, 24, 45, 38, 54, 48, 62, 58],
    palette: {
      bg: '#04060c',
      surface: '#0a0f1c',
      accent: '#01f4ff',
      accent2: '#ff2a6d',
      profit: '#00f5d4',
      loss: '#ff2a6d'
    },
    sampleText: '₹54.49L +18.4%'
  },
  light: {
    id: 'light',
    name: 'Stripe Editorial',
    designSystem: 'Solar Daylight System',
    principles: ['Ivory Paper Ground', 'Deep Navy Ink', 'Royal Cobalt Accents'],
    tag: 'STRIPE LIGHT',
    badge: 'DAYLIGHT LUXE',
    description: 'Pristine daylight executive publication system with clean white paper surfaces, deep navy ink, and royal cobalt blue accents.',
    primaryAccent: '#2563eb',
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
      accent: '#2563eb',
      accent2: '#7c3aed',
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
    if (saved === 'holographic') return 'light';
    return (saved as ThemeMode) || 'dusk';
  });

  const setTheme = (newTheme: ThemeMode) => {
    setThemeState(newTheme);
    localStorage.setItem('vaultra_theme', newTheme);
    document.documentElement.setAttribute('data-theme', newTheme);
  };

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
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
