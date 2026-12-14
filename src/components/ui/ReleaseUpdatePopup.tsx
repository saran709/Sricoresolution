import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, ChevronDown, ChevronUp, X } from 'lucide-react';
import {
  LATEST_PLATFORM_RELEASE,
  OPEN_RELEASE_POPUP_EVENT,
  PLATFORM_RELEASES,
  PlatformRelease,
  isReleaseSeen,
  markReleaseSeen,
} from '../../data/platformUpdates';
import { useWebsiteSettings } from '../../contexts/WebsiteSettingsContext';

const AUTH_SUPPRESSED_PREFIXES = [
  '/login',
  '/register',
  '/signup',
  '/verify-email',
  '/forgot-password',
  '/setup',
  '/unauthorized',
];

function isAuthOnlyRoute(pathname: string): boolean {
  const normalized = pathname.toLowerCase();
  return AUTH_SUPPRESSED_PREFIXES.some(
    (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`)
  );
}

export function ReleaseUpdatePopup() {
  const location = useLocation();
  const navigate = useNavigate();
  const { settings, loading: settingsLoading } = useWebsiteSettings();

  const [isOpen, setIsOpen] = useState(false);
  const [overrideRelease, setOverrideRelease] = useState<PlatformRelease | null>(null);
  const [showPrevious, setShowPrevious] = useState(false);

  const liveAdminRelease: PlatformRelease | null = useMemo(() => {
    const cfg = settings.releasePopup;
    if (!cfg || !cfg.enabled || !cfg.id || !cfg.title || !cfg.changes?.length) {
      return null;
    }
    return {
      id: cfg.id,
      versionLabel: cfg.versionLabel || 'Platform Update',
      dateLabel: cfg.dateLabel || 'Latest',
      title: cfg.title,
      summary: cfg.summary || 'Here is a summary of the latest improvements on the platform.',
      changes: cfg.changes.map((line) => {
        const splitIdx = line.indexOf(' — ');
        if (splitIdx > 0) {
          return {
            title: line.slice(0, splitIdx).trim(),
            description: line.slice(splitIdx + 3).trim(),
          };
        }
        return {
          title: line,
          description: '',
        };
      }),
      ctaLabel: cfg.ctaLabel,
      ctaUrl: cfg.ctaUrl,
    };
  }, [settings.releasePopup]);

  const activeRelease: PlatformRelease = useMemo(() => {
    if (overrideRelease) return overrideRelease;
    if (liveAdminRelease && !isReleaseSeen(liveAdminRelease.id)) {
      return liveAdminRelease;
    }
    if (!isReleaseSeen(LATEST_PLATFORM_RELEASE.id)) {
      return LATEST_PLATFORM_RELEASE;
    }
    return liveAdminRelease || LATEST_PLATFORM_RELEASE;
  }, [overrideRelease, liveAdminRelease]);

  const previousReleases = useMemo(
    () => PLATFORM_RELEASES.filter((rel) => rel.id !== activeRelease.id),
    [activeRelease.id]
  );

  // Automatically open once per unseen release on any non-auth page
  useEffect(() => {
    if (settingsLoading) return;
    if (isAuthOnlyRoute(location.pathname)) return;
    if (overrideRelease) return;

    const candidate =
      liveAdminRelease && !isReleaseSeen(liveAdminRelease.id)
        ? liveAdminRelease
        : !isReleaseSeen(LATEST_PLATFORM_RELEASE.id)
        ? LATEST_PLATFORM_RELEASE
        : null;

    if (!candidate) return;

    const timer = window.setTimeout(() => {
      setIsOpen(true);
    }, 650);

    return () => window.clearTimeout(timer);
  }, [location.pathname, liveAdminRelease, settingsLoading, overrideRelease]);

  // Allow reopening or live admin preview from anywhere in the app
  useEffect(() => {
    const handleOpenEvent = (event: Event) => {
      const customEvent = event as CustomEvent<{ release?: PlatformRelease }>;
      setOverrideRelease(customEvent.detail?.release || null);
      setShowPrevious(false);
      setIsOpen(true);
    };
    window.addEventListener(OPEN_RELEASE_POPUP_EVENT, handleOpenEvent);
    return () => window.removeEventListener(OPEN_RELEASE_POPUP_EVENT, handleOpenEvent);
  }, []);

  // Escape key dismissal
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        handleDismiss();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, activeRelease.id, overrideRelease]);

  const handleDismiss = () => {
    if (!overrideRelease) {
      markReleaseSeen(activeRelease.id);
    }
    setIsOpen(false);
    setOverrideRelease(null);
    setShowPrevious(false);
  };

  const handleNavigateLink = (url: string) => {
    if (!overrideRelease) {
      markReleaseSeen(activeRelease.id);
    }
    setIsOpen(false);
    setOverrideRelease(null);
    setShowPrevious(false);
    if (url.startsWith('/')) {
      navigate(url);
    } else {
      window.location.href = url;
    }
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="release-update-popup-title"
      aria-describedby="release-update-popup-summary"
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 sm:p-6 bg-slate-950/55 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={handleDismiss}
    >
      <div
        className="relative w-full max-w-lg max-h-[85vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl text-slate-900 dark:text-slate-100 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 pt-6 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <span className="font-mono tabular-nums text-amber-700 dark:text-amber-400 font-semibold">
                {activeRelease.versionLabel}
              </span>
              {activeRelease.dateLabel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{activeRelease.dateLabel}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>Recent Changes</span>
            </div>
            <h2
              id="release-update-popup-title"
              className="mt-1.5 text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white leading-snug"
            >
              {activeRelease.title}
            </h2>
            <p
              id="release-update-popup-summary"
              className="mt-1 text-sm text-slate-600 dark:text-slate-400 leading-relaxed"
            >
              {activeRelease.summary}
            </p>
          </div>

          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Close update notice"
            className="inline-flex items-center justify-center w-9 h-9 -mr-1 -mt-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Change List */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          <ol className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {activeRelease.changes.map((change, index) => (
              <li key={`${activeRelease.id}-${index}`} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-start gap-3">
                  <span className="font-mono tabular-nums text-xs font-semibold text-slate-400 dark:text-slate-500 pt-0.5 shrink-0">
                    {String(index + 1).padStart(2, '0')}.
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                      {change.title}
                    </p>
                    {change.description && (
                      <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                        {change.description}
                      </p>
                    )}
                    {change.linkUrl && (
                      <button
                        type="button"
                        onClick={() => handleNavigateLink(change.linkUrl!)}
                        className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded cursor-pointer"
                      >
                        <span>{change.linkLabel || 'Open page'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ol>

          {/* Optional Earlier Updates */}
          {previousReleases.length > 0 && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowPrevious((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition-colors cursor-pointer"
              >
                {showPrevious ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
                <span>
                  {showPrevious
                    ? 'Hide earlier updates'
                    : `View earlier updates (${previousReleases.length})`}
                </span>
              </button>

              {showPrevious && (
                <div className="mt-3 space-y-4">
                  {previousReleases.map((rel) => (
                    <div
                      key={rel.id}
                      className="pt-3 border-t border-slate-100 dark:border-slate-800/70 first:border-t-0 first:pt-0"
                    >
                      <div className="flex items-center gap-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        <span className="font-mono tabular-nums">{rel.versionLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>{rel.dateLabel}</span>
                      </div>
                      <p className="mt-0.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                        {rel.title}
                      </p>
                      <ul className="mt-1.5 space-y-1 text-xs text-slate-600 dark:text-slate-400">
                        {rel.changes.map((item, idx) => (
                          <li key={`${rel.id}-c-${idx}`}>
                            — <span className="font-medium text-slate-700 dark:text-slate-300">{item.title}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-100 dark:border-slate-800">
          {activeRelease.ctaLabel && activeRelease.ctaUrl ? (
            <button
              type="button"
              onClick={() => handleNavigateLink(activeRelease.ctaUrl!)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{activeRelease.ctaLabel}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Shown once per new update
            </span>
          )}

          <button
            type="button"
            onClick={handleDismiss}
            className="inline-flex items-center justify-center px-5 py-2 rounded-lg bg-slate-900 dark:bg-amber-400 hover:bg-slate-800 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 cursor-pointer"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
