import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { isRouteEligibleForAds } from '../lib/adEligibility';

const AD_OVERLAY_SELECTORS = [
  '.google-auto-placed',
  '#google_vignette',
  'ins.adsbygoogle[data-vignette-loaded]',
  'ins.adsbygoogle[data-anchor-shown]',
  'iframe[src*="googlesyndication"]',
  'iframe[src*="doubleclick"]',
  'iframe[name^="google_ads_iframe"]',
];

/**
 * Removes any residual Google AdSense overlays, anchor ads, or body locks when the user
 * navigates into authentication, dashboard, or admin screens so ads or ad-blockers can
 * never cover forms, trap focus, or break sign-in flows.
 */
export function scrubResidualAdElements() {
  if (typeof document === 'undefined' || !document.body) return;

  try {
    document.body.removeAttribute('data-google-ad-ignore');
    document.body.classList.remove('adsbygoogle-noablate');

    // Unlock scroll if an AdSense vignette overlay previously locked the viewport
    if (document.body.style.overflow === 'hidden' && document.querySelector('#google_vignette, ins.adsbygoogle[data-vignette-loaded]')) {
      document.body.style.overflow = '';
    }
    if (document.documentElement.style.overflow === 'hidden' && document.querySelector('#google_vignette, ins.adsbygoogle[data-vignette-loaded]')) {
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
 * Ensures document.body never carries ad-related classes or attributes
 * (such as `adsbygoogle-noablate` or `data-google-ad-ignore`) that trigger
 * third-party ad-blocker cosmetic filters (`display: none !important` on body),
 * and scrubs lingering AdSense overlays on auth/dashboard/non-eligible routes.
 */
export function useAdPolicyGuard() {
  const location = useLocation();

  useEffect(() => {
    if (typeof document === 'undefined' || !document.body) return;

    document.body.removeAttribute('data-google-ad-ignore');
    document.body.classList.remove('adsbygoogle-noablate');

    if (!isRouteEligibleForAds(location.pathname)) {
      scrubResidualAdElements();
    }
  }, [location.pathname]);
}

