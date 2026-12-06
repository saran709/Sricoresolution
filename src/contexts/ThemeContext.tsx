import React, { createContext, useContext, useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { useWebsiteSettings } from './WebsiteSettingsContext';

export type ThemeMode = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

export interface ThemeContextType {
  theme: ResolvedTheme;
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  isDark: boolean;
}

const STORAGE_KEY = 'sricore_theme_mode';

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

function getInitialThemeMode(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = localStorage.getItem(STORAGE_KEY) as ThemeMode | null;
    if (saved === 'dark' || saved === 'light' || saved === 'system') {
      return saved;
    }
  } catch {
    // ignore localStorage errors
  }
  return 'light';
}

function getSystemPreference(): ResolvedTheme {
  if (typeof window === 'undefined') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

// Convert hex to rgb for rgba tint generation
function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const cleanHex = hex.replace('#', '').trim();
  if (cleanHex.length === 3) {
    return {
      r: parseInt(cleanHex[0] + cleanHex[0], 16),
      g: parseInt(cleanHex[1] + cleanHex[1], 16),
      b: parseInt(cleanHex[2] + cleanHex[2], 16),
    };
  }
  if (cleanHex.length === 6) {
    return {
      r: parseInt(cleanHex.substring(0, 2), 16),
      g: parseInt(cleanHex.substring(2, 4), 16),
      b: parseInt(cleanHex.substring(4, 6), 16),
    };
  }
  return null;
}

// Lighten hex color slightly for dark mode contrast if needed
function lightenHex(hex: string, percent = 15): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return hex;
  const r = Math.min(255, Math.round(rgb.r + (255 - rgb.r) * (percent / 100)));
  const g = Math.min(255, Math.round(rgb.g + (255 - rgb.g) * (percent / 100)));
  const b = Math.min(255, Math.round(rgb.b + (255 - rgb.b) * (percent / 100)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [themeMode, setThemeModeState] = useState<ThemeMode>(getInitialThemeMode);
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(getSystemPreference);
  const { settings } = useWebsiteSettings();

  // Listen to system preference changes
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => {
      setSystemTheme(e.matches ? 'dark' : 'light');
    };

    mediaQuery.addEventListener('change', handler);
    return () => mediaQuery.removeEventListener('change', handler);
  }, []);

  const resolvedTheme: ResolvedTheme = useMemo(() => {
    if (themeMode === 'system') return systemTheme;
    return themeMode;
  }, [themeMode, systemTheme]);

  const isDark = resolvedTheme === 'dark';

  const setThemeMode = useCallback((mode: ThemeMode) => {
    setThemeModeState(mode);
    try {
      localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // ignore localStorage errors
    }
  }, []);

  const toggleTheme = useCallback(() => {
    const nextMode: ThemeMode = resolvedTheme === 'dark' ? 'light' : 'dark';
    setThemeMode(nextMode);
  }, [resolvedTheme, setThemeMode]);

  const basePrimary = settings?.theme?.primary || '#F5B800';
  const baseHover = settings?.theme?.primaryHover || '#DCA500';
  const basePrimaryLight = settings?.theme?.primaryLight || '#FFF7DB';
  const baseAccent = settings?.theme?.accent || '#F5B800';
  const lastAppliedSignatureRef = useRef<string>('');

  // Dynamically update CSS variables and class on document root only when values actually change
  useEffect(() => {
    const signature = `${isDark}|${basePrimary}|${baseHover}|${basePrimaryLight}|${baseAccent}`;
    if (lastAppliedSignatureRef.current === signature) {
      return;
    }

    const root = document.documentElement;
    const rgb = hexToRgb(basePrimary) || { r: 245, g: 184, b: 0 };
    const metaThemeColor = document.querySelector('meta[name="theme-color"]');

    lastAppliedSignatureRef.current = signature;

    if (isDark) {
      root.classList.add('dark');
      root.setAttribute('data-theme', 'dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      root.setAttribute('data-theme', 'light');
      root.style.colorScheme = 'light';
    }

    if (metaThemeColor) {
      metaThemeColor.setAttribute('content', isDark ? '#0B1220' : '#FFFFFF');
    }

    if (isDark) {
      // DARK THEME — PREMIUM MIDNIGHT
      const darkPrimary =
        basePrimary.toUpperCase() === '#F5B800' ? '#F5B800' : lightenHex(basePrimary, 12);
      const darkHover =
        basePrimary.toUpperCase() === '#F5B800' ? '#FFCA28' : lightenHex(basePrimary, 20);
      const darkLightTint = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.16)`;
      const darkAccent =
        baseAccent.toUpperCase() === '#F5B800' ? '#F5B800' : lightenHex(baseAccent, 10);

      root.style.setProperty('--theme-primary', darkPrimary);
      root.style.setProperty('--theme-primary-hover', darkHover);
      root.style.setProperty('--theme-primary-light', darkLightTint);
      root.style.setProperty('--theme-accent', darkAccent);
      root.style.setProperty('--brand-accent', darkAccent);
      root.style.setProperty('--theme-ring', `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.45)`);

      root.style.setProperty('--bg-main', '#0B1220');
      root.style.setProperty('--bg-page', '#0B1220');
      root.style.setProperty('--bg-secondary', '#111C2E');
      root.style.setProperty('--bg-light', '#111C2E');
      root.style.setProperty('--bg-surface-subtle', '#111C2E');
      root.style.setProperty('--bg-card', '#19283D');
      root.style.setProperty('--bg-surface', '#19283D');
      root.style.setProperty('--bg-surface-elevated', '#24344A');
      root.style.setProperty('--bg-input', '#111C2E');
      root.style.setProperty('--bg-navbar', '#0B1220');
      root.style.setProperty('--bg-sidebar', '#080E19');
      root.style.setProperty('--bg-hover', '#24344A');

      root.style.setProperty('--text-primary', '#F8FAFC');
      root.style.setProperty('--text-secondary', '#AAB7C8');
      root.style.setProperty('--text-muted', '#AAB7C8');
      root.style.setProperty('--text-inverse', '#101828');

      root.style.setProperty('--border-color', '#263449');
      root.style.setProperty('--border-default', '#263449');
      root.style.setProperty('--border-subtle', '#19283D');
      root.style.setProperty('--border-strong', '#334663');
    } else {
      // LIGHT THEME — PREMIUM CORPORATE
      root.style.setProperty('--theme-primary', basePrimary);
      root.style.setProperty('--theme-primary-hover', baseHover);
      root.style.setProperty('--theme-primary-light', basePrimaryLight);
      root.style.setProperty('--theme-accent', baseAccent);
      root.style.setProperty('--brand-accent', baseAccent);
      root.style.setProperty('--theme-ring', `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.35)`);

      root.style.setProperty('--bg-main', '#FFFFFF');
      root.style.setProperty('--bg-page', '#FFFFFF');
      root.style.setProperty('--bg-secondary', '#F3F5F8');
      root.style.setProperty('--bg-light', '#F3F5F8');
      root.style.setProperty('--bg-surface-subtle', '#F3F5F8');
      root.style.setProperty('--bg-card', '#FFFFFF');
      root.style.setProperty('--bg-surface', '#FFFFFF');
      root.style.setProperty('--bg-surface-elevated', '#FFFFFF');
      root.style.setProperty('--bg-input', '#FFFFFF');
      root.style.setProperty('--bg-navbar', '#FFFFFF');
      root.style.setProperty('--bg-sidebar', '#101828');
      root.style.setProperty('--bg-hover', '#FFF7DB');

      root.style.setProperty('--text-primary', '#101828');
      root.style.setProperty('--text-secondary', '#667085');
      root.style.setProperty('--text-muted', '#667085');
      root.style.setProperty('--text-inverse', '#FFFFFF');

      root.style.setProperty('--border-color', '#EAECF0');
      root.style.setProperty('--border-default', '#EAECF0');
      root.style.setProperty('--border-subtle', '#F3F5F8');
      root.style.setProperty('--border-strong', '#D0D5DD');
    }
  }, [isDark, basePrimary, baseHover, basePrimaryLight, baseAccent]);

  const value = useMemo(
    () => ({
      theme: resolvedTheme,
      themeMode,
      setThemeMode,
      toggleTheme,
      isDark,
    }),
    [resolvedTheme, themeMode, setThemeMode, toggleTheme, isDark]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
