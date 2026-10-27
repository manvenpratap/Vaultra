import React, { createContext, useContext, useState, useEffect } from 'react';

export type ThemeMode = 'dusk' | 'cyberpunk' | 'bloomberg' | 'zen' | 'light';

interface ThemeContextType {
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  themeConfig: {
    name: string;
    description: string;
    tag: string;
    primaryAccent: string;
  };
}

export const THEME_DETAILS: Record<ThemeMode, { name: string; description: string; tag: string; primaryAccent: string }> = {
  dusk: {
    name: 'Hallmark Dusk (Recommended)',
    description: 'Calm institutional wealth console in smoked slate glass, lit edges, Wix typography, and periwinkle signals.',
    tag: 'DUSK',
    primaryAccent: '#a594fd'
  },
  cyberpunk: {
    name: 'Cyberpunk HUD',
    description: 'Cyber-industrial workstation with neon glow, glassmorphism, and high-contrast grid visuals.',
    tag: 'CYBERPUNK',
    primaryAccent: '#01f4ff'
  },
  bloomberg: {
    name: 'Bloomberg Pro Terminal',
    description: 'Wall Street institutional terminal with high-density amber monospaced grid and sharp square borders.',
    tag: 'BLOOMBERG',
    primaryAccent: '#ffb703'
  },
  zen: {
    name: 'Neumorphic Zen',
    description: 'Ultra-clean luxury slate wealth sanctuary with soft ambient shadows and pill typography.',
    tag: 'ZEN SLATE',
    primaryAccent: '#6366f1'
  },
  light: {
    name: 'Solar Aurora (Light)',
    description: 'Pristine high-contrast executive light mode with clean ivory cards, deep slate text, and electric blue accents.',
    tag: 'SOLAR LIGHT',
    primaryAccent: '#2563eb'
  }
};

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
    <ThemeContext.Provider value={{ theme, setTheme, themeConfig: THEME_DETAILS[theme] }}>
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
