import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

const ThemeContext = createContext({
  theme: 'light',
  themeMode: 'light',
  setThemeMode: () => {},
  toggleTheme: () => {},
  isDark: false,
  isSystem: false,
});

export function ThemeProvider({ children }) {
  // Theme Mode can be 'light' | 'dark' | 'system'
  // Default is 'light' (Light mode by default for any device when opened first)
  const [themeMode, setThemeModeState] = useState(() => {
    try {
      const savedMode = localStorage.getItem('campus_cafe_theme_mode');
      if (savedMode === 'system' || savedMode === 'light' || savedMode === 'dark') {
        return savedMode;
      }
      // Strictly default to 'light' (Light Mode by default on first load)
      return 'light';
    } catch {
      return 'light';
    }
  });

  // Track system OS preference dynamically
  const [systemIsDark, setSystemIsDark] = useState(() => {
    try {
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch {
      return false;
    }
  });

  // Listen for live OS theme changes when in 'system' mode
  useEffect(() => {
    if (!window.matchMedia) return;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    
    const handleChange = (e) => {
      setSystemIsDark(e.matches);
    };

    // Modern API with fallback
    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener('change', handleChange);
    } else if (mediaQuery.addListener) {
      mediaQuery.addListener(handleChange);
    }

    return () => {
      if (mediaQuery.removeEventListener) {
        mediaQuery.removeEventListener('change', handleChange);
      } else if (mediaQuery.removeListener) {
        mediaQuery.removeListener(handleChange);
      }
    };
  }, []);

  // Compute effective theme ('light' or 'dark')
  const effectiveTheme = themeMode === 'system' ? (systemIsDark ? 'dark' : 'light') : themeMode;

  // Apply to DOM & sync localStorage
  useEffect(() => {
    const root = document.documentElement;
    if (effectiveTheme === 'dark') {
      root.classList.add('dark');
      root.setAttribute('data-theme', 'dark');
    } else {
      root.classList.remove('dark');
      root.setAttribute('data-theme', 'light');
    }

    try {
      localStorage.setItem('campus_cafe_theme_mode', themeMode);
      localStorage.setItem('campus_cafe_theme', effectiveTheme);

      // Dynamically update smartphone status-bar and navigation bezel color
      const metaThemeColor = document.querySelector('meta[name="theme-color"]');
      if (metaThemeColor) {
        metaThemeColor.setAttribute('content', effectiveTheme === 'dark' ? '#000000' : '#ffffff');
      }
    } catch {
      // quota or storage unavailable
    }
  }, [themeMode, effectiveTheme]);

  const setThemeMode = useCallback((mode) => {
    if (mode === 'system' || mode === 'light' || mode === 'dark') {
      setThemeModeState(mode);
    }
  }, []);

  // Cycle toggle: system -> light -> dark -> system
  const toggleTheme = useCallback(() => {
    setThemeModeState((prev) => {
      if (prev === 'system') return 'light';
      if (prev === 'light') return 'dark';
      return 'system';
    });
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        theme: effectiveTheme,
        themeMode,
        setThemeMode,
        toggleTheme,
        isDark: effectiveTheme === 'dark',
        isSystem: themeMode === 'system',
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}

export default ThemeContext;
