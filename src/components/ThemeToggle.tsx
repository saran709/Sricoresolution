import React from 'react';
import { Sun, Moon, Monitor } from 'lucide-react';
import { useTheme, ThemeMode } from '../contexts/ThemeContext';
import { cn } from '../utils/cn';

export interface ThemeToggleProps {
  className?: string;
  variant?: 'icon' | 'switch' | 'dropdown' | 'pill' | 'fab';
  showLabel?: boolean;
  surface?: 'auto' | 'sidebar';
}

export function ThemeToggle({
  className,
  variant = 'icon',
  showLabel = false,
  surface = 'auto',
}: ThemeToggleProps) {
  const { themeMode, setThemeMode, toggleTheme, isDark } = useTheme();

  const options: { mode: ThemeMode; label: string; title: string; Icon: typeof Sun }[] = [
    { mode: 'light', label: 'Light', title: 'Light theme (Premium Corporate)', Icon: Sun },
    { mode: 'dark', label: 'Dark', title: 'Dark theme (Premium Midnight)', Icon: Moon },
    { mode: 'system', label: 'System', title: 'Match system preference', Icon: Monitor },
  ];

  if (variant === 'switch' || variant === 'pill' || variant === 'dropdown') {
    const isSidebarSurface = surface === 'sidebar';
    return (
      <div
        role="group"
        aria-label="Theme appearance selector"
        className={cn(
          'inline-flex items-center p-0.5 rounded-lg border transition-colors',
          isSidebarSurface
            ? 'border-[#263449] bg-[#111C2E]'
            : 'border-[var(--border-color)] bg-[var(--bg-secondary)]',
          className
        )}
      >
        {options.map(({ mode, label, title, Icon }) => {
          const isActive = themeMode === mode;
          return (
            <button
              key={mode}
              type="button"
              onClick={() => setThemeMode(mode)}
              aria-pressed={isActive}
              aria-label={`${label} theme`}
              title={title}
              className={cn(
                'px-2 py-1 rounded-md text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer',
                isActive
                  ? 'bg-[#F5B800] text-[#101828] shadow-xs font-bold'
                  : isSidebarSurface
                  ? 'text-[#AAB7C8] hover:text-[#F8FAFC] hover:bg-[#24344A]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
              )}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              {(showLabel || variant === 'switch') && <span>{label}</span>}
            </button>
          );
        })}
      </div>
    );
  }

  if (variant === 'fab') {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
        title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
        className={cn(
          'fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-3.5 py-2.5 rounded-full border border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-primary)] shadow-lg hover:border-[#F5B800] hover:bg-[var(--bg-hover)] transition-all cursor-pointer',
          className
        )}
      >
        {isDark ? (
          <>
            <Sun className="w-4 h-4 text-[#F5B800]" />
            <span className="text-xs font-bold hidden sm:inline">Light Theme</span>
          </>
        ) : (
          <>
            <Moon className="w-4 h-4 text-[#F5B800]" />
            <span className="text-xs font-bold hidden sm:inline">Dark Theme</span>
          </>
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className={cn(
        'relative p-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] hover:border-[#F5B800] focus:outline-none focus:ring-2 focus:ring-[#F5B800]/35 transition-all duration-200 shadow-xs inline-flex items-center justify-center gap-2 cursor-pointer',
        className
      )}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
    >
      <div className="relative w-4 h-4 flex items-center justify-center">
        {isDark ? (
          <Sun className="w-4 h-4 text-[#F5B800] transition-transform duration-200" />
        ) : (
          <Moon className="w-4 h-4 text-[#101828] transition-transform duration-200" />
        )}
      </div>
      {showLabel && (
        <span className="text-xs font-semibold">{isDark ? 'Light' : 'Dark'}</span>
      )}
    </button>
  );
}

export default ThemeToggle;
