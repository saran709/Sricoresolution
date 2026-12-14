export interface PlatformUpdateChange {
  title: string;
  description: string;
  linkUrl?: string;
  linkLabel?: string;
}

export interface PlatformRelease {
  id: string;
  versionLabel: string;
  dateLabel: string;
  title: string;
  summary: string;
  changes: PlatformUpdateChange[];
  ctaLabel?: string;
  ctaUrl?: string;
}

const SEEN_RELEASES_STORAGE_KEY = 'sricore_seen_platform_updates_v1';
export const OPEN_RELEASE_POPUP_EVENT = 'sricore:open-release-popup';

/**
 * Append a new entry at the top of PLATFORM_RELEASES with a unique `id`
 * whenever a new update is released. Every visitor/user who has not yet
 * dismissed that `id` will automatically see the What's New popup on
 * their current page.
 */
export const PLATFORM_RELEASES: PlatformRelease[] = [
  {
    id: '2026.12.14-r4',
    versionLabel: 'Release 2026.12.14',
    dateLabel: 'Dec 14, 2026',
    title: 'Full Admin Website Content Access & Dashboard Polish',
    summary:
      'Administrators now have complete access to edit website content alongside smoother dashboard navigation.',
    changes: [
      {
        title: 'Full Website Content Access for All Admins',
        description:
          'Any active Administrator account can now edit and publish live website copy, branding, themes, and update popups.',
      },
      {
        title: 'Persistent Dashboard Sidebar Scroll & Cleaner Menu',
        description:
          'Clicking pages near the bottom of the admin or user sidebar preserves your scroll position, with the visible scrollbar hidden.',
      },
      {
        title: 'Separated Admin Settings & Role Permissions',
        description:
          'Company identity, UPI QR billing, bank details, and invoice terms now live in a dedicated Settings page distinct from Role Permissions.',
      },
    ],
    ctaLabel: 'Explore Engineering Blog',
    ctaUrl: '/blog',
  },
  {
    id: '2026.12.14-r3',
    versionLabel: 'Release 2026.12.14',
    dateLabel: 'Dec 14, 2026',
    title: 'Latest Platform & Dashboard Updates',
    summary:
      'Improved dashboard navigation stability alongside our recent menu, blog, and admin settings upgrades.',
    changes: [
      {
        title: 'Persistent Dashboard Sidebar Scroll & Cleaner Menu',
        description:
          'Clicking pages near the bottom of the admin or user sidebar now keeps your menu position intact, with the visible sidebar scrollbar hidden for a cleaner look.',
      },
      {
        title: 'Separated Admin Settings & Role Permissions',
        description:
          'Company identity, UPI QR billing, bank details, and invoice terms now live in a dedicated Settings page distinct from Role Permissions.',
      },
      {
        title: 'Engineering Projects in Blog & Unified Careers',
        description:
          'Verified case studies now live inside the Engineering Blog, and Full-Time Careers and Internships are combined on one page.',
        linkUrl: '/blog?tab=projects',
        linkLabel: 'View Engineering Projects',
      },
    ],
    ctaLabel: 'Explore Engineering Blog',
    ctaUrl: '/blog',
  },
  {
    id: '2026.12.14-r2',
    versionLabel: 'Release 2026.12',
    dateLabel: 'Dec 14, 2026',
    title: 'What’s New on Sricore Solutions',
    summary:
      'We have streamlined navigation, unified our career portals, and upgraded the admin workspace for faster workflows.',
    changes: [
      {
        title: 'Engineering Projects inside the Engineering Blog',
        description:
          'Browse verified case studies and technical articles together in one searchable Engineering Blog hub.',
        linkUrl: '/blog?tab=projects',
        linkLabel: 'View projects',
      },
      {
        title: 'Dedicated Resources & Academy Menus',
        description:
          'Quickly access Technical Consultations, Blog & Projects, and FAQ under Resources, and Training & Careers under Academy.',
        linkUrl: '/consultations',
        linkLabel: 'Explore resources',
      },
      {
        title: 'Unified Careers & Internships Page',
        description:
          'Full-time engineering roles and 1-month industrial internships now live together on a single filterable page.',
        linkUrl: '/careers',
        linkLabel: 'Browse openings',
      },
    ],
    ctaLabel: 'Explore Engineering Blog',
    ctaUrl: '/blog',
  },
  {
    id: '2026.12.10-r1',
    versionLabel: 'Release 2026.12',
    dateLabel: 'Dec 10, 2026',
    title: 'Multi-Revenue Platform & Self-Service Checkout',
    summary:
      'Launched self-service product catalogs, manual UPI QR checkout with UTR verification, and live training enrolment.',
    changes: [
      {
        title: 'Products, Digital Store & Maintenance Plans',
        description:
          'Compare software products, source-code packs, and monthly SLA maintenance tiers with transparent pricing.',
        linkUrl: '/pricing',
        linkLabel: 'View pricing',
      },
      {
        title: 'Direct UPI QR & Invoice Verification',
        description:
          'Instant dynamic UPI QR generation with duplicate UTR protection and downloadable receipts.',
      },
    ],
  },
];

export const LATEST_PLATFORM_RELEASE: PlatformRelease = PLATFORM_RELEASES[0];

export function getSeenReleaseIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SEEN_RELEASES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function isReleaseSeen(releaseId: string): boolean {
  if (!releaseId) return true;
  return getSeenReleaseIds().includes(releaseId);
}

export function markReleaseSeen(releaseId: string): void {
  if (typeof window === 'undefined' || !releaseId) return;
  try {
    const current = getSeenReleaseIds();
    if (!current.includes(releaseId)) {
      const next = [...current.slice(-24), releaseId];
      window.localStorage.setItem(SEEN_RELEASES_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage access errors in restricted browsing modes
  }
}

export function triggerReleasePopupPreview(customRelease?: PlatformRelease): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(OPEN_RELEASE_POPUP_EVENT, {
      detail: customRelease ? { release: customRelease } : undefined,
    })
  );
}
