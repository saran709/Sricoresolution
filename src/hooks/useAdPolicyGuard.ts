import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import {
  isDashboardOrPrivateRoute,
  isPublicAdPage,
  isRouteEligibleForAds,
} from '../lib/adEligibility';

const PUBLIC_AD_SCRIPTS: ReadonlyArray<{ id: string; src: string }> = [
  {
    id: 'sricore-public-ad-script-1',
    src: 'https://afders.org/1/db85ac5f6af81cc74dde70498bcb74f2',
  },
  {
    id: 'sricore-public-ad-script-2',
    src: 'https://bicea.org/14/b56cfa1a851a176ec876e99ede9cc9ad',
  },
];

const AD_OVERLAY_SELECTORS = [
  '.google-auto-placed',
  '#google_vignette',
  '#container-adf91a51811978d49049600b617127b4',
  'ins.adsbygoogle',
  'ins.adsbygoogle[data-vignette-loaded]',
  'ins.adsbygoogle[data-anchor-shown]',
  'iframe[src*="googlesyndication"]',
  'iframe[src*="doubleclick"]',
  'iframe[name^="google_ads_iframe"]',
  'iframe[src*="afders.org"]',
  'iframe[src*="bicea.org"]',
  'script[src*="afders.org"]',
  'script[src*="bicea.org"]',
  'script#sricore-public-ad-script-1',
  'script#sricore-public-ad-script-2',
];

let publicExternalAdsLoadedInSession = false;

function mountPublicAdScripts() {
  if (typeof document === 'undefined' || !document.head) return;

  for (const cfg of PUBLIC_AD_SCRIPTS) {
    if (document.getElementById(cfg.id)) continue;
    const script = document.createElement('script');
    script.id = cfg.id;
    script.async = true;
    script.setAttribute('data-cfasync', 'false');
    script.src = cfg.src;
    document.head.appendChild(script);
  }
  publicExternalAdsLoadedInSession = true;
}

function unmountPublicAdScripts() {
  if (typeof document === 'undefined') return;
  for (const cfg of PUBLIC_AD_SCRIPTS) {
    document.getElementById(cfg.id)?.remove();
  }
  document
    .querySelectorAll('script[src*="afders.org"], script[src*="bicea.org"]')
    .forEach((node) => {
      try {
        node.remove();
      } catch {
        // Ignore already-detached nodes
      }
    });
}

/**
 * Removes any residual Google AdSense or third-party ad overlays, scripts, anchor ads,
 * or body locks when the user navigates into authentication, dashboard, or admin screens
 * so ads can never appear on dashboards or interfere with sign-in/workspace flows.
 */
export function scrubResidualAdElements() {
  if (typeof document === 'undefined' || !document.body) return;

  try {
    unmountPublicAdScripts();

    document.body.removeAttribute('data-google-ad-ignore');
    document.body.classList.remove('adsbygoogle-noablate');

    // Unlock scroll if an AdSense vignette overlay previously locked the viewport
    if (
      document.body.style.overflow === 'hidden' &&
      document.querySelector('#google_vignette, ins.adsbygoogle[data-vignette-loaded]')
    ) {
      document.body.style.overflow = '';
    }
    if (
      document.documentElement.style.overflow === 'hidden' &&
      document.querySelector('#google_vignette, ins.adsbygoogle[data-vignette-loaded]')
    ) {
      document.documentElement.style.overflow = '';
    }

    for (const selector of AD_OVERLAY_SELECTORS) {
      document.querySelectorAll(selector).forEach((node) => {
        try {
          node.remove();
        } catch {
          // Ignore nodes already detached by ad blockers
        }
      });
    }
  } catch {
    // Never let DOM cleanup fail or block rendering
  }
}

/**
 * useAdPolicyGuard Hook
 *
 * Strictly isolates all ads to public pages only:
 * - Loads public-page ad scripts ONLY when on eligible public routes (`isPublicAdPage`).
 * - Completely blocks and scrubs all ad scripts and DOM overlays on user dashboards,
 *   admin consoles, auth routes, and private pages.
 * - If third-party ad scripts were previously loaded on a public page in the current
 *   document and the user navigates into a dashboard/admin/auth route, performs a single
 *   clean navigation so any in-memory third-party click/popup listeners are completely wiped.
 */
export function useAdPolicyGuard() {
  const location = useLocation();

  useEffect(() => {
    if (typeof document === 'undefined' || !document.body) return;

    document.body.removeAttribute('data-google-ad-ignore');
    document.body.classList.remove('adsbygoogle-noablate');

    const pathname = location.pathname;
    const allowPublicScripts = isPublicAdPage(pathname);
    const isPrivateOrDashboard = isDashboardOrPrivateRoute(pathname);

    if (isPrivateOrDashboard || !allowPublicScripts) {
      scrubResidualAdElements();

      // If external ad scripts previously ran in this document, wipe their in-memory
      // global event listeners/timers once upon entering any dashboard/admin/auth route.
      if (isPrivateOrDashboard && publicExternalAdsLoadedInSession && typeof window !== 'undefined') {
        publicExternalAdsLoadedInSession = false;
        window.location.replace(window.location.href);
        return;
      }

      // Guard against any late-appended ad overlays on non-public/dashboard routes
      if (typeof MutationObserver !== 'undefined') {
        const observer = new MutationObserver(() => {
          if (!isRouteEligibleForAds(window.location.pathname)) {
            for (const selector of AD_OVERLAY_SELECTORS) {
              document.querySelectorAll(selector).forEach((node) => {
                try {
                  node.remove();
                } catch {
                  // Ignore
                }
              });
            }
          }
        });
        observer.observe(document.body, { childList: true });
        return () => observer.disconnect();
      }
      return;
    }

    // Eligible public page: mount public-page ad scripts
    mountPublicAdScripts();
  }, [location.pathname]);
}
