import React, { createContext, useContext, useState, useEffect } from 'react';

export type ThemeMode = 'cyberpunk' | 'bloomberg' | 'zen' | 'holographic';

interface ThemeContextType {
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  themeConfig: {
    name: string;
    description: string;
    icon: string;
    primaryAccent: string;
  };
}

export const THEME_DETAILS: Record<ThemeMode, { name: string; description: string; icon: string; primaryAccent: string }> = {
  cyberpunk: {
    name: 'Cyberpunk HUD',
    description: 'Cyber-industrial workstation with neon glow, glassmorphism, and high-contrast grid visuals.',
    icon: '⚡',
    primaryAccent: '#01f4ff'
  },
  bloomberg: {
    name: 'Bloomberg Pro Terminal',
    description: 'Wall Street institutional terminal with high-density amber monospaced grid and sharp square borders.',
    icon: '📊',
    primaryAccent: '#ffb703'
  },
  zen: {
    name: 'Neumorphic Zen',
    description: 'Ultra-clean luxury slate wealth sanctuary with soft ambient shadows and pill typography.',
    icon: '✨',
    primaryAccent: '#6366f1'
  },
  holographic: {
    name: 'Matrix Holo Grid',
    description: 'Sci-Fi tactical HUD with phosphor matrix green scanlines, HUD brackets, and vector grid graphics.',
    icon: '🛸',
    primaryAccent: '#00ff66'
  }
};

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('vaultra_theme');
    return (saved as ThemeMode) || 'cyberpunk';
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
