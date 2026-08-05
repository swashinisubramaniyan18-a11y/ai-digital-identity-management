import { createContext, useContext, useState, useEffect, useCallback } from 'react';

const ThemeContext = createContext(null);

const ACCENTS = [
  { name: 'Cyan', value: '#00f0ff', hover: '#00c8d4' },
  { name: 'Pink', value: '#ff2d95', hover: '#e6007a' },
  { name: 'Green', value: '#00ff88', hover: '#00cc6a' },
  { name: 'Purple', value: '#b026ff', hover: '#9020e0' },
];

function ThemeProvider({ children }) {
  const [dark, setDark] = useState(() => {
    const stored = localStorage.getItem('theme_mode');
    return stored ? stored === 'dark' : true;
  });

  const [accent, setAccent] = useState(() => {
    return localStorage.getItem('theme_accent') || 'blue';
  });

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', dark ? 'dark' : 'light');
    localStorage.setItem('theme_mode', dark ? 'dark' : 'light');
  }, [dark]);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-accent', accent);
    localStorage.setItem('theme_accent', accent);

    const a = ACCENTS.find((c) => c.name.toLowerCase() === accent) || ACCENTS[0];
    root.style.setProperty('--primary', a.value);
    root.style.setProperty('--primary-hover', a.hover);
  }, [accent]);

  const toggleDark = useCallback(() => setDark((d) => !d), []);

  const value = { dark, toggleDark, accent, setAccent, accents: ACCENTS };

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}

export { ThemeProvider, useTheme, ACCENTS };
