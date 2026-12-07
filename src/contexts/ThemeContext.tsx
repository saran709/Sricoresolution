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

  const basePrimary = settings?.theme?.primary || '#FACC15';
  const baseHover = settings?.theme?.primaryHover || '#EAB308';
  const basePrimaryLight = settings?.theme?.primaryLight || '#FEF9C3';
  const baseAccent = settings?.theme?.accent || '#FACC15';
  const lastAppliedSignatureRef = useRef<string>('');

  // Dynamically update CSS variables and class on document root only when values actually change
  useEffect(() => {
    const signature = `${isDark}|${basePrimary}|${baseHover}|${basePrimaryLight}|${baseAccent}`;
    if (lastAppliedSignatureRef.current === signature) {
      return;
    }

    const root = document.documentElement;
    const rgb = hexToRgb(basePrimary) || { r: 250, g: 204, b: 21 };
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
      metaThemeColor.setAttribute('content', isDark ? '#0B0F19' : '#F8FAFC');
    }

    if (isDark) {
      // [data-theme="dark"]
      const darkAccentYellow = '#EAB308';
      const darkAccentHover = '#FACC15';
      const darkLightTint = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.16)`;

      root.style.setProperty('--bg-primary', '#0B0F19');
      root.style.setProperty('--bg-surface', '#151C2C');
      root.style.setProperty('--border-subtle', '#263147');
      root.style.setProperty('--text-primary', '#F8FAFC');
      root.style.setProperty('--text-secondary', '#94A3B8');
      root.style.setProperty('--accent-yellow', darkAccentYellow);
      root.style.setProperty('--accent-hover', darkAccentHover);
      root.style.setProperty('--accent-text', '#0B0F19');

      root.style.setProperty('--theme-primary', darkAccentYellow);
      root.style.setProperty('--theme-primary-hover', darkAccentHover);
      root.style.setProperty('--theme-primary-light', darkLightTint);
      root.style.setProperty('--theme-accent', darkAccentYellow);
      root.style.setProperty('--brand-accent', darkAccentYellow);
      root.style.setProperty('--brand-yellow', darkAccentYellow);
      root.style.setProperty('--brand-yellow-hover', darkAccentHover);
      root.style.setProperty('--theme-ring', `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.45)`);

      root.style.setProperty('--bg-main', '#0B0F19');
      root.style.setProperty('--bg-page', '#0B0F19');
      root.style.setProperty('--bg-secondary', '#0B0F19');
      root.style.setProperty('--bg-light', '#0B0F19');
      root.style.setProperty('--bg-surface-subtle', '#0B0F19');
      root.style.setProperty('--bg-card', '#151C2C');
      root.style.setProperty('--bg-surface-elevated', '#151C2C');
      root.style.setProperty('--bg-input', '#0B0F19');
      root.style.setProperty('--bg-navbar', '#0B0F19');
      root.style.setProperty('--bg-sidebar', '#0B0F19');
      root.style.setProperty('--bg-hover', '#151C2C');

      root.style.setProperty('--text-muted', '#94A3B8');
      root.style.setProperty('--text-inverse', '#0B0F19');

      root.style.setProperty('--border-color', '#263147');
      root.style.setProperty('--border-default', '#263147');
      root.style.setProperty('--border-strong', '#263147');
    } else {
      // :root (Light Theme)
      root.style.setProperty('--bg-primary', '#F8FAFC');
      root.style.setProperty('--bg-surface', '#FFFFFF');
      root.style.setProperty('--border-subtle', '#E2E8F0');
      root.style.setProperty('--text-primary', '#0F172A');
      root.style.setProperty('--text-secondary', '#334155');
      root.style.setProperty('--accent-yellow', '#FACC15');
      root.style.setProperty('--accent-hover', '#EAB308');
      root.style.setProperty('--accent-text', '#0F172A');

      root.style.setProperty('--theme-primary', '#FACC15');
      root.style.setProperty('--theme-primary-hover', '#EAB308');
      root.style.setProperty('--theme-primary-light', 'rgba(250, 204, 21, 0.16)');
      root.style.setProperty('--theme-accent', '#FACC15');
      root.style.setProperty('--brand-accent', '#FACC15');
      root.style.setProperty('--brand-yellow', '#FACC15');
      root.style.setProperty('--brand-yellow-hover', '#EAB308');
      root.style.setProperty('--theme-ring', 'rgba(250, 204, 21, 0.35)');

      root.style.setProperty('--bg-main', '#F8FAFC');
      root.style.setProperty('--bg-page', '#F8FAFC');
      root.style.setProperty('--bg-secondary', '#F8FAFC');
      root.style.setProperty('--bg-light', '#F8FAFC');
      root.style.setProperty('--bg-surface-subtle', '#F8FAFC');
      root.style.setProperty('--bg-card', '#FFFFFF');
      root.style.setProperty('--bg-surface-elevated', '#FFFFFF');
      root.style.setProperty('--bg-input', '#FFFFFF');
      root.style.setProperty('--bg-navbar', '#FFFFFF');
      root.style.setProperty('--bg-sidebar', '#0F172A');
      root.style.setProperty('--bg-hover', '#F8FAFC');

      root.style.setProperty('--text-muted', '#334155');
      root.style.setProperty('--text-inverse', '#FFFFFF');

      root.style.setProperty('--border-color', '#E2E8F0');
      root.style.setProperty('--border-default', '#E2E8F0');
      root.style.setProperty('--border-strong', '#E2E8F0');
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
