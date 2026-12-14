import React, { createContext, useContext, useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { doc, getDoc, getDocFromCache, setDoc, writeBatch, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { APP_CONFIG } from '../config';
import { purgeUntrustedClientStorage } from '../lib/securityGuard';
import { useAuth } from './AuthContext';
import { useRBAC } from './RBACContext';

export interface ThemeColors {
  primary: string;           // e.g. '#2563eb'
  primaryHover: string;      // e.g. '#1d4ed8'
  primaryLight: string;      // e.g. '#eff6ff'
  accent: string;            // e.g. '#3b82f6'
  headerBg: 'light' | 'dark' | 'brand' | 'glass';
  heroBg: 'subtle' | 'gradient' | 'white' | 'dark';
  footerBg: 'dark' | 'midnight' | 'brand' | 'slate';
  borderRadius: 'rounded-none' | 'rounded-md' | 'rounded-xl' | 'rounded-full';
  fontFamily: 'sans' | 'mono' | 'tech';
}

export interface AnnouncementSettings {
  enabled: boolean;
  text: string;
  linkText: string;
  linkUrl: string;
  bgColor: string;
  textColor: string;
}

export interface HeroContent {
  badge: string;
  title: string;
  titleHighlight: string;
  description: string;
  primaryCtaText: string;
  primaryCtaLink: string;
  secondaryCtaText: string;
  secondaryCtaLink: string;
  monitorLabel: string;
  uptime: string;
  cpuLoad: string;
  statsBadges: string[];
}

export interface MetricItem {
  id: string;
  value: string;
  label: string;
  description: string;
}

export interface CoreValueItem {
  id: string;
  title: string;
  description: string;
}

export interface AboutContent {
  heroTitle: string;
  heroSubtitle: string;
  story: string;
  mission: string;
  vision: string;
  coreValues: CoreValueItem[];
}

export interface ServicesContent {
  heroTitle: string;
  heroSubtitle: string;
  introDescription: string;
}

export interface ContactInfo {
  primaryEmail: string;
  supportEmail: string;
  primaryPhone: string;
  altPhone: string;
  address: string;
  workingHours: string;
  mapEmbedUrl: string;
}

export interface SocialLinks {
  linkedin: string;
  twitter: string;
  github: string;
  instagram: string;
  youtube: string;
}

export interface LiveReleasePopupConfig {
  id: string;
  enabled: boolean;
  versionLabel: string;
  dateLabel: string;
  title: string;
  summary: string;
  changes: string[];
  ctaLabel?: string;
  ctaUrl?: string;
}

export interface WebsiteSettings {
  brandName: string;
  brandTagline: string;
  brandDescription: string;
  logoUrl?: string;
  theme: ThemeColors;
  announcement: AnnouncementSettings;
  releasePopup?: LiveReleasePopupConfig;
  hero: HeroContent;
  metrics: MetricItem[];
  about: AboutContent;
  services: ServicesContent;
  contact: ContactInfo;
  socials: SocialLinks;
  footerCopyright: string;
  updatedAt?: any;
  updatedBy?: string;
}

export function normalizeBrandName(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return 'Sricore Solutions';
  if (/^sri\s*core\s*solutions$/i.test(trimmed)) {
    return 'Sricore Solutions';
  }
  return trimmed;
}

export function formatBrandParts(raw?: string): { primary: string; accent: string } {
  const normalized = normalizeBrandName(raw);
  if (/^sricore\s+solutions$/i.test(normalized)) {
    return { primary: 'SRICORE', accent: 'SOLUTIONS' };
  }
  const parts = normalized.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return {
      primary: parts[0],
      accent: parts.slice(1).join(' '),
    };
  }
  // Single word that isn't Sricore Solutions: don't append duplicate SOLUTIONS if it already ends with solutions
  if (/solutions$/i.test(normalized) && normalized.length > 9) {
    const prefix = normalized.slice(0, normalized.length - 9).trim();
    return {
      primary: prefix || normalized,
      accent: prefix ? 'SOLUTIONS' : '',
    };
  }
  return { primary: normalized, accent: '' };
}

export const DEFAULT_WEBSITE_SETTINGS: WebsiteSettings = {
  brandName: normalizeBrandName(APP_CONFIG.company.name),
  brandTagline: APP_CONFIG.company.tagline || 'Technology Solutions & Services',
  brandDescription: APP_CONFIG.company.description || 'A premier technology partner offering comprehensive solutions in software, hardware, AI/ML, and research.',
  logoUrl: '/logo.png',
  theme: {
    primary: '#FACC15',       // Accent Yellow
    primaryHover: '#EAB308',  // Accent Hover
    primaryLight: '#FEF9C3',  // Soft Yellow tint
    accent: '#FACC15',        // Accent Yellow
    headerBg: 'light',
    heroBg: 'dark',
    footerBg: 'dark',
    borderRadius: 'rounded-md',
    fontFamily: 'sans'
  },
  announcement: {
    enabled: true,
    text: 'Applications are open for Summer 2026 Engineering & Research Internships!',
    linkText: 'Apply Today',
    linkUrl: '/internships',
    bgColor: '#1D2939',
    textColor: '#FFFFFF'
  },
  hero: {
    badge: 'Professional Technology Services',
    title: 'Engineering Enterprise',
    titleHighlight: 'Digital Foundations',
    description: 'Sricore Solutions delivers high-performance software development, industrial IoT, and AI-driven research services. We bridge the gap between academic innovation and commercial engineering excellence.',
    primaryCtaText: 'Get a Project Quote',
    primaryCtaLink: '/enquiry',
    secondaryCtaText: 'Apply for Internship',
    secondaryCtaLink: '/internships',
    monitorLabel: 'Core Engineering Divisions',
    uptime: '99.9%',
    cpuLoad: '100%',
    statsBadges: ['ISO Standards', 'Industrial IoT', 'AI Certified']
  },
  metrics: [
    { id: '1', value: '120+', label: 'Delivered Projects', description: 'Enterprise software, embedded systems & AI implementations' },
    { id: '2', value: '50+', label: 'Corporate Clients', description: 'Across manufacturing, healthcare & logistics' },
    { id: '3', value: '99.9%', label: 'Platform Reliability', description: 'High uptime SLA guaranteed for all cloud systems' },
    { id: '4', value: '25+', label: 'Research Publications', description: 'Patents and IEEE conference contributions' }
  ],
  about: {
    heroTitle: 'About Sricore Solutions',
    heroSubtitle: 'We are a team of dedicated engineers, researchers, and technologists committed to solving complex industrial challenges through innovative technical solutions.',
    story: 'Founded with a clear vision to bridge academic research with industrial capability, Sricore Solutions has grown into a versatile engineering partner for organizations worldwide.',
    mission: 'To empower organizations by delivering robust, scalable, and cutting-edge technology solutions that drive efficiency and growth. We strive to bridge the gap between academic research and industrial application.',
    vision: 'To be the premier technology partner recognized globally for excellence in software engineering, embedded systems, artificial intelligence, and applied research.',
    coreValues: [
      { id: '1', title: 'Engineering Excellence', description: 'We maintain the highest standards in our technical architecture, code quality, and system design.' },
      { id: '2', title: 'Innovation First', description: 'We continuously explore emerging technologies to provide forward-thinking solutions that keep our clients ahead.' },
      { id: '3', title: 'Integrity & Trust', description: 'We prioritize transparent communication, data privacy, and ethical practices in every client engagement.' },
      { id: '4', title: 'Continuous Learning', description: 'We nurture young talent through immersive internships, mentoring the next generation of engineers.' }
    ]
  },
  services: {
    heroTitle: 'Cutting-Edge Technical Capabilities',
    heroSubtitle: 'From robust cloud infrastructures to intelligent hardware sensors, we build solutions that endure.',
    introDescription: 'Our interdisciplinary team combines deep theoretical insight with battle-tested industry practices to tackle high-complexity engineering challenges.'
  },
  contact: {
    primaryEmail: APP_CONFIG.company.contact.email || 'contact@sricoresolutions.com',
    supportEmail: 'support@sricoresolutions.com',
    primaryPhone: APP_CONFIG.company.contact.phone || '+91 98402 34567',
    altPhone: '+91 98402 34568',
    address: APP_CONFIG.company.contact.address || 'Salem, Tamil Nadu, India',
    workingHours: 'Monday - Friday: 9:00 AM - 6:30 PM IST',
    mapEmbedUrl: 'https://www.google.com/maps?q=Salem,+Tamil+Nadu,+India&output=embed'
  },
  socials: {
    linkedin: 'https://linkedin.com/company/sricore-solutions',
    twitter: 'https://twitter.com/sricoresolutions',
    github: 'https://github.com/sricore-solutions',
    instagram: 'https://instagram.com/sricoresolutions',
    youtube: 'https://youtube.com/@sricoresolutions'
  },
  footerCopyright: '© ' + new Date().getFullYear() + ' Sricore Solutions Pvt Ltd. All rights reserved.'
};

function sanitizeSafeLink(raw: string | undefined, fallback: string): string {
  if (!raw || typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return fallback;
  }
  return fallback;
}

function sanitizeSafeHex(raw: string | undefined, fallback: string): string {
  if (!raw || typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(trimmed) ? trimmed : fallback;
}

async function verifyAdminWriteWithOptionalServer(): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || user.isAnonymous) return false;
  try {
    const idToken = await user.getIdToken();
    const res = await fetch('/api/rbac/validate-action', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ action: 'manage' }),
    });
    // If optional backend route is not deployed (e.g. static SPA hosting), defer directly to Firestore Security Rules
    if (res.status === 404 || res.status === 405 || res.status >= 500) {
      return true;
    }
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data?.allowed);
  } catch {
    // Network/offline/static fallback: Firestore Security Rules enforce isAdmin() authoritatively
    return true;
  }
}

function normalizeSettingsPayload(
  parsed: Partial<WebsiteSettings>,
  fallback: WebsiteSettings = DEFAULT_WEBSITE_SETTINGS
): WebsiteSettings {
  const rawTheme = (parsed.theme || {}) as Partial<ThemeColors>;
  const rawPrimaryLower = (rawTheme.primary || '').toLowerCase();
  const isLegacyPalette =
    !rawPrimaryLower ||
    rawPrimaryLower === '#2563eb' ||
    rawPrimaryLower === '#1d4ed8' ||
    rawPrimaryLower === '#3b82f6' ||
    rawPrimaryLower === '#d97706' ||
    rawPrimaryLower === '#b45309' ||
    rawPrimaryLower === '#f59e0b';

  const finalTheme = isLegacyPalette
    ? { ...DEFAULT_WEBSITE_SETTINGS.theme }
    : {
        ...DEFAULT_WEBSITE_SETTINGS.theme,
        ...rawTheme,
        primary: sanitizeSafeHex(rawTheme.primary, DEFAULT_WEBSITE_SETTINGS.theme.primary),
        primaryHover: sanitizeSafeHex(rawTheme.primaryHover, DEFAULT_WEBSITE_SETTINGS.theme.primaryHover),
        primaryLight: sanitizeSafeHex(rawTheme.primaryLight, DEFAULT_WEBSITE_SETTINGS.theme.primaryLight),
        accent: sanitizeSafeHex(rawTheme.accent, DEFAULT_WEBSITE_SETTINGS.theme.accent),
      };

  const mergedHero = { ...DEFAULT_WEBSITE_SETTINGS.hero, ...(parsed.hero || {}) };
  if (mergedHero.monitorLabel === 'Live Monitoring Interface') {
    mergedHero.monitorLabel = DEFAULT_WEBSITE_SETTINGS.hero.monitorLabel;
  }
  if (mergedHero.cpuLoad === '74%') {
    mergedHero.cpuLoad = DEFAULT_WEBSITE_SETTINGS.hero.cpuLoad;
  }
  const mergedContact = { ...DEFAULT_WEBSITE_SETTINGS.contact, ...(parsed.contact || {}) };
  if (
    !mergedContact.address ||
    /\bnamakkal\b|\b637018\b|namakkal.*chennai/i.test(mergedContact.address)
  ) {
    mergedContact.address = DEFAULT_WEBSITE_SETTINGS.contact.address;
  }
  if (
    !mergedContact.mapEmbedUrl ||
    /namakkal|11\.2188849/i.test(mergedContact.mapEmbedUrl)
  ) {
    mergedContact.mapEmbedUrl = DEFAULT_WEBSITE_SETTINGS.contact.mapEmbedUrl;
  }
  const mergedSocials = { ...DEFAULT_WEBSITE_SETTINGS.socials, ...(parsed.socials || {}) };

  const rawAnnBgLower = (parsed.announcement?.bgColor || '').toLowerCase();
  const isLegacyAnnouncementBg =
    !rawAnnBgLower ||
    rawAnnBgLower === '#1e40af' ||
    rawAnnBgLower === '#2563eb' ||
    rawAnnBgLower === '#b45309' ||
    rawAnnBgLower === '#d97706';

  return {
    ...fallback,
    ...parsed,
    brandName: normalizeBrandName(parsed.brandName || fallback.brandName),
    logoUrl: sanitizeSafeLink(parsed.logoUrl, DEFAULT_WEBSITE_SETTINGS.logoUrl || '/logo.png'),
    theme: finalTheme,
    announcement: {
      ...DEFAULT_WEBSITE_SETTINGS.announcement,
      ...(parsed.announcement || {}),
      linkUrl: sanitizeSafeLink(parsed.announcement?.linkUrl, DEFAULT_WEBSITE_SETTINGS.announcement.linkUrl),
      bgColor: sanitizeSafeHex(
        isLegacyAnnouncementBg
          ? DEFAULT_WEBSITE_SETTINGS.announcement.bgColor
          : parsed.announcement?.bgColor,
        DEFAULT_WEBSITE_SETTINGS.announcement.bgColor
      ),
      textColor: sanitizeSafeHex(parsed.announcement?.textColor, DEFAULT_WEBSITE_SETTINGS.announcement.textColor),
    },
    hero: {
      ...mergedHero,
      primaryCtaLink: sanitizeSafeLink(mergedHero.primaryCtaLink, DEFAULT_WEBSITE_SETTINGS.hero.primaryCtaLink),
      secondaryCtaLink: sanitizeSafeLink(mergedHero.secondaryCtaLink, DEFAULT_WEBSITE_SETTINGS.hero.secondaryCtaLink),
    },
    metrics:
      Array.isArray(parsed.metrics) && parsed.metrics.length > 0
        ? parsed.metrics
        : fallback.metrics,
    about: { ...DEFAULT_WEBSITE_SETTINGS.about, ...(parsed.about || {}) },
    services: { ...DEFAULT_WEBSITE_SETTINGS.services, ...(parsed.services || {}) },
    contact: {
      ...mergedContact,
      mapEmbedUrl: sanitizeSafeLink(mergedContact.mapEmbedUrl, DEFAULT_WEBSITE_SETTINGS.contact.mapEmbedUrl),
    },
    socials: {
      linkedin: sanitizeSafeLink(mergedSocials.linkedin, DEFAULT_WEBSITE_SETTINGS.socials.linkedin),
      twitter: sanitizeSafeLink(mergedSocials.twitter, DEFAULT_WEBSITE_SETTINGS.socials.twitter),
      github: sanitizeSafeLink(mergedSocials.github, DEFAULT_WEBSITE_SETTINGS.socials.github),
      instagram: sanitizeSafeLink(mergedSocials.instagram, DEFAULT_WEBSITE_SETTINGS.socials.instagram),
      youtube: sanitizeSafeLink(mergedSocials.youtube, DEFAULT_WEBSITE_SETTINGS.socials.youtube),
    },
    releasePopup: parsed.releasePopup
      ? {
          id: String(parsed.releasePopup.id || '').trim().slice(0, 80),
          enabled: Boolean(parsed.releasePopup.enabled),
          versionLabel: String(parsed.releasePopup.versionLabel || 'Platform Update').trim().slice(0, 40),
          dateLabel: String(parsed.releasePopup.dateLabel || '').trim().slice(0, 32),
          title: String(parsed.releasePopup.title || '').trim().slice(0, 120),
          summary: String(parsed.releasePopup.summary || '').trim().slice(0, 300),
          changes: Array.isArray(parsed.releasePopup.changes)
            ? parsed.releasePopup.changes
                .map((item) => String(item || '').trim())
                .filter(Boolean)
                .slice(0, 8)
            : [],
          ctaLabel: parsed.releasePopup.ctaLabel
            ? String(parsed.releasePopup.ctaLabel).trim().slice(0, 48)
            : undefined,
          ctaUrl: parsed.releasePopup.ctaUrl
            ? sanitizeSafeLink(parsed.releasePopup.ctaUrl, '')
            : undefined,
        }
      : fallback.releasePopup,
  };
}

export interface WebsiteSettingsContextType {
  settings: WebsiteSettings;
  loading: boolean;
  saveSettings: (newSettings: Partial<WebsiteSettings>, updatedByUid?: string) => Promise<boolean>;
  resetToDefaults: (updatedByUid?: string) => Promise<boolean>;
}

const WebsiteSettingsContext = createContext<WebsiteSettingsContextType>({
  settings: DEFAULT_WEBSITE_SETTINGS,
  loading: false,
  saveSettings: async () => false,
  resetToDefaults: async () => false
});

export function WebsiteSettingsProvider({ children }: { children: React.ReactNode }) {
  const { currentUser, userProfile, isAdmin: authIsAdmin } = useAuth();
  const { actualRole, simulatedRole } = useRBAC();
  // Never hydrate or cache website CMS settings in localStorage where DevTools can alter them.
  const [settings, setSettings] = useState<WebsiteSettings>(DEFAULT_WEBSITE_SETTINGS);
  const [loading, setLoading] = useState<boolean>(true);
  const settingsRef = useRef<WebsiteSettings>(settings);
  settingsRef.current = settings;

  const isAuthorizedAdmin = Boolean(
    currentUser &&
      !currentUser.isAnonymous &&
      userProfile?.isActive !== false &&
      (authIsAdmin || actualRole === 'ADMIN') &&
      !simulatedRole
  );
  const adminContextRef = useRef({
    isAuthorizedAdmin,
    uid: currentUser?.uid || '',
  });
  adminContextRef.current = {
    isAuthorizedAdmin,
    uid: currentUser?.uid || '',
  };

  useEffect(() => {
    let cancelled = false;
    purgeUntrustedClientStorage();

    const fetchSettingsOnce = async () => {
      const cmsRef = doc(db, 'settings', 'website_cms');
      // 1. Hydrate immediately from Firestore's local IndexedDB cache when available
      try {
        const cachedSnap = await getDocFromCache(cmsRef);
        if (!cancelled && cachedSnap.exists()) {
          const cachedData = cachedSnap.data() as Partial<WebsiteSettings>;
          setSettings((prev) => normalizeSettingsPayload(cachedData, prev));
          setLoading(false);
        }
      } catch {
        // Cache miss on first visit is normal
      }

      // 2. Reconcile with fresh server document
      try {
        const snapshot = await getDoc(cmsRef);
        if (cancelled) return;

        if (snapshot.exists()) {
          const data = snapshot.data() as Partial<WebsiteSettings>;
          setSettings((prev) => normalizeSettingsPayload(data, prev));
        } else {
          const legacySnap = await getDoc(doc(db, 'settings', 'website_content'));
          if (cancelled) return;
          if (legacySnap.exists()) {
            const legacyData = legacySnap.data();
            setSettings((prev) => ({
              ...prev,
              brandDescription: legacyData.companyDescription || prev.brandDescription,
              contact: {
                ...prev.contact,
                primaryEmail: legacyData.contactEmail || prev.contact.primaryEmail,
                primaryPhone: legacyData.contactPhone || prev.contact.primaryPhone,
                address:
                  legacyData.contactAddress &&
                  !/\bnamakkal\b|\b637018\b|namakkal.*chennai/i.test(String(legacyData.contactAddress))
                    ? legacyData.contactAddress
                    : DEFAULT_WEBSITE_SETTINGS.contact.address,
              },
            }));
          }
        }
      } catch (error) {
        console.warn('Firestore settings fetch error (retaining official defaults):', error);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void fetchSettingsOnce();
    return () => {
      cancelled = true;
    };
  }, []);

  const saveSettings = useCallback(async (newSettings: Partial<WebsiteSettings>, updatedByUid?: string): Promise<boolean> => {
    const { isAuthorizedAdmin: canEdit, uid } = adminContextRef.current;
    if (!canEdit || !uid) {
      return false;
    }

    const serverAllowed = await verifyAdminWriteWithOptionalServer();
    if (!serverAllowed) {
      return false;
    }

    const previousSettings = settingsRef.current;
    try {
      const sanitizedNext = normalizeSettingsPayload({
        ...previousSettings,
        ...newSettings,
      });
      const merged: WebsiteSettings = {
        ...sanitizedNext,
        updatedAt: serverTimestamp(),
        updatedBy: updatedByUid || uid,
      };

      // Optimistically apply verified settings to UI while atomic batch commits
      setSettings(sanitizedNext);

      const batch = writeBatch(db);
      batch.set(doc(db, 'settings', 'website_cms'), merged, { merge: true });
      batch.set(
        doc(db, 'settings', 'website_content'),
        {
          companyDescription: merged.brandDescription || merged.about.story,
          contactEmail: merged.contact.primaryEmail,
          contactPhone: merged.contact.primaryPhone,
          contactAddress: merged.contact.address,
          updatedAt: serverTimestamp(),
          updatedBy: updatedByUid || uid,
        },
        { merge: true }
      );
      await batch.commit();

      purgeUntrustedClientStorage();
      return true;
    } catch (err) {
      console.error('Failed to save website settings:', err);
      setSettings(previousSettings);
      return false;
    }
  }, []);

  const resetToDefaults = useCallback(async (updatedByUid?: string): Promise<boolean> => {
    const { isAuthorizedAdmin: canEdit, uid } = adminContextRef.current;
    if (!canEdit || !uid) {
      return false;
    }

    const serverAllowed = await verifyAdminWriteWithOptionalServer();
    if (!serverAllowed) {
      return false;
    }

    try {
      const defaults = {
        ...DEFAULT_WEBSITE_SETTINGS,
        updatedAt: serverTimestamp(),
        updatedBy: updatedByUid || uid,
      };
      await setDoc(doc(db, 'settings', 'website_cms'), defaults);
      purgeUntrustedClientStorage();
      setSettings(DEFAULT_WEBSITE_SETTINGS);
      return true;
    } catch (err) {
      console.error('Failed to reset website settings:', err);
      return false;
    }
  }, []);

  const value = useMemo<WebsiteSettingsContextType>(
    () => ({ settings, loading, saveSettings, resetToDefaults }),
    [settings, loading, saveSettings, resetToDefaults]
  );

  return (
    <WebsiteSettingsContext.Provider value={value}>
      {children}
    </WebsiteSettingsContext.Provider>
  );
}

export function useWebsiteSettings() {
  const context = useContext(WebsiteSettingsContext);
  if (!context) {
    throw new Error('useWebsiteSettings must be used within a WebsiteSettingsProvider');
  }
  return context;
}
