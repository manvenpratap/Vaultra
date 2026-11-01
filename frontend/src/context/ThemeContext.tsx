import React, { createContext, useContext, useState, useEffect } from 'react';

export type ThemeMode = 'dusk' | 'cyberpunk' | 'bloomberg' | 'zen' | 'light';

export interface ThemeOption {
  id: ThemeMode;
  name: string;
  tag: string;
  badge?: string;
  description: string;
  primaryAccent: string;
  fontDisplay: string;
  fontBody: string;
  fontMono: string;
  fontPairing: string;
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
    name: 'Hallmark Dusk',
    tag: 'DUSK',
    badge: 'RECOMMENDED',
    description: 'Calm institutional wealth console in smoked slate glass, lit edges, and periwinkle signals.',
    primaryAccent: '#a594fd',
    fontDisplay: '"Wix Madefor Display", sans-serif',
    fontBody: '"Wix Madefor Text", sans-serif',
    fontMono: '"JetBrains Mono", monospace',
    fontPairing: 'Wix Madefor + JetBrains Mono',
    palette: {
      bg: '#0f141f',
      surface: '#151b28',
      accent: '#a594fd',
      accent2: '#ffaa40',
      profit: '#10b981',
      loss: '#fb7185'
    },
    sampleText: '₹54.49L +18.4%'
  },
  cyberpunk: {
    id: 'cyberpunk',
    name: 'Cyberpunk HUD',
    tag: 'CYBERPUNK',
    badge: 'NEON MATRIX',
    description: 'High-contrast cyber-industrial workstation with sharp neon glow and glass grid visuals.',
    primaryAccent: '#01f4ff',
    fontDisplay: "'Syne', sans-serif",
    fontBody: "'Outfit', sans-serif",
    fontMono: "'JetBrains Mono', monospace",
    fontPairing: 'Syne + Outfit + JetBrains',
    palette: {
      bg: '#05070f',
      surface: '#0c101d',
      accent: '#01f4ff',
      accent2: '#9d4edd',
      profit: '#00f5d4',
      loss: '#ff2a6d'
    },
    sampleText: '₹54.49L +18.4%'
  },
  bloomberg: {
    id: 'bloomberg',
    name: 'Bloomberg Terminal',
    tag: 'BLOOMBERG',
    badge: 'WALL STREET',
    description: 'Dense institutional terminal with high-contrast amber monospaced grid and sharp square borders.',
    primaryAccent: '#ffb703',
    fontDisplay: "'IBM Plex Mono', monospace",
    fontBody: "'IBM Plex Mono', monospace",
    fontMono: "'IBM Plex Mono', monospace",
    fontPairing: 'IBM Plex Mono (Pure Terminal)',
    palette: {
      bg: '#080a0e',
      surface: '#12151e',
      accent: '#ffb703',
      accent2: '#fb8500',
      profit: '#00ff66',
      loss: '#ff3333'
    },
    sampleText: '₹54.49L +18.4%'
  },
  zen: {
    id: 'zen',
    name: 'Neumorphic Zen',
    tag: 'ZEN SLATE',
    badge: 'SANCTUARY',
    description: 'Clean luxury slate wealth sanctuary with soft ambient indigo lighting and pill typography.',
    primaryAccent: '#6366f1',
    fontDisplay: "'Outfit', sans-serif",
    fontBody: "'Outfit', sans-serif",
    fontMono: "'Fira Code', monospace",
    fontPairing: 'Outfit + Fira Code',
    palette: {
      bg: '#070c1a',
      surface: '#101c36',
      accent: '#6366f1',
      accent2: '#8b5cf6',
      profit: '#10b981',
      loss: '#f43f5e'
    },
    sampleText: '₹54.49L +18.4%'
  },
  light: {
    id: 'light',
    name: 'Solar Aurora',
    tag: 'SOLAR LIGHT',
    badge: 'DAY LUXE',
    description: 'Pristine high-contrast executive light mode with clean ivory cards and royal blue accents.',
    primaryAccent: '#2563eb',
    fontDisplay: '"Wix Madefor Display", sans-serif',
    fontBody: '"Wix Madefor Text", sans-serif',
    fontMono: '"JetBrains Mono", monospace',
    fontPairing: 'Wix Madefor + JetBrains Mono',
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
