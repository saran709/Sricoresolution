import {
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from './firebase';
import { PublicProfile, PublicProfileVisibility } from '../types';
import { CanonicalRole } from './rbac';
import { sanitizeSafeHttpUrl } from '../components/ui/DriveLinkInput';
import { logActivity } from './activityLogger';

export const RESERVED_PROFILE_SLUGS = new Set([
  'admin',
  'administrator',
  'api',
  'about',
  'auth',
  'careers',
  'career',
  'contact',
  'dashboard',
  'enquiry',
  'forgot-password',
  'home',
  'internships',
  'login',
  'logout',
  'notifications',
  'privacy',
  'profile',
  'profiles',
  'projects',
  'register',
  'services',
  'settings',
  'setup',
  'solutions',
  'support',
  'terms',
  'unauthorized',
  'verify-email',
]);

/**
 * Private keys that must NEVER be persisted into publicProfiles/{uid}
 * or returned from public profile lookups.
 */
export const FORBIDDEN_PUBLIC_PROFILE_KEYS = [
  'phone',
  'email',
  'privateEmail',
  'salary',
  'stipend',
  'attendance',
  'payments',
  'leaves',
  'leaveRequests',
  'evaluations',
  'adminNotes',
  'permissionOverrides',
  'limitOverrides',
  'verificationExpiresAt',
  'password',
] as const;

export const DEFAULT_PUBLIC_VISIBILITY: PublicProfileVisibility = {
  summary: true,
  skills: true,
  education: true,
  experience: true,
  projects: true,
  certifications: true,
  achievements: true,
  links: true,
  roleDetails: true,
};

export function normalizeProfileSlug(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
}

export function validateProfileSlug(raw: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const normalized = normalizeProfileSlug(raw);
  if (normalized.length < 3) {
    return {
      valid: false,
      normalized,
      error: 'Profile URL slug must be at least 3 characters (letters, numbers, hyphens).',
    };
  }
  if (normalized.length > 60) {
    return {
      valid: false,
      normalized,
      error: 'Profile URL slug cannot exceed 60 characters.',
    };
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Use only lowercase letters, numbers, and single hyphens.',
    };
  }
  if (RESERVED_PROFILE_SLUGS.has(normalized)) {
    return {
      valid: false,
      normalized,
      error: `"${normalized}" is a reserved platform path. Choose another URL slug.`,
    };
  }
  return { valid: true, normalized };
}

function cleanText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function cleanUrl(val: unknown): string | undefined {
  if (typeof val !== 'string' || !val.trim()) return undefined;
  const safe = sanitizeSafeHttpUrl(val.trim());
  return safe || undefined;
}

/**
 * Strict allowlist sanitizer guaranteeing private user data NEVER leaks into publicProfiles.
 */
export function buildPublicProfilePayload(
  draft: Partial<PublicProfile>,
  uid: string,
  role: CanonicalRole
): PublicProfile {
  const slugCheck = validateProfileSlug(draft.slug || '');
  const safeVisibility: PublicProfileVisibility = {
    summary: draft.visibility?.summary !== false,
    skills: draft.visibility?.skills !== false,
    education: draft.visibility?.education !== false,
    experience: draft.visibility?.experience !== false,
    projects: draft.visibility?.projects !== false,
    certifications: draft.visibility?.certifications !== false,
    achievements: draft.visibility?.achievements !== false,
    links: draft.visibility?.links !== false,
    roleDetails: draft.visibility?.roleDetails !== false,
  };

  const payload: PublicProfile = {
    uid,
    slug: slugCheck.normalized,
    isPublished: Boolean(draft.isPublished),
    role,
    displayName: cleanText(draft.displayName, 100) || 'Sri Core Member',
    designation: cleanText(draft.designation, 120),
    organization: cleanText(draft.organization, 120),
    department: cleanText(draft.department, 100),
    location: cleanText(draft.location, 100),
    photoUrl: cleanUrl(draft.photoUrl) || '',
    bannerUrl: cleanUrl(draft.bannerUrl) || '',
    summary: cleanText(draft.summary, 1600),
    industry: cleanText(draft.industry, 100),
    companyDescription: cleanText(draft.companyDescription, 1200),
    mentoringAreas: Array.isArray(draft.mentoringAreas)
      ? draft.mentoringAreas
          .map((s) => cleanText(s, 60))
          .filter(Boolean)
          .slice(0, 15)
      : [],
    internshipTrack: cleanText(draft.internshipTrack, 120),
    internshipDuration: cleanText(draft.internshipDuration, 60),
    skills: Array.isArray(draft.skills)
      ? Array.from(new Set(draft.skills.map((s) => cleanText(s, 50)).filter(Boolean))).slice(0, 30)
      : [],
    education: Array.isArray(draft.education)
      ? draft.education
          .filter((item) => item && cleanText(item.institution, 120) && cleanText(item.degree, 120))
          .slice(0, 10)
          .map((item, idx) => ({
            id: cleanText(item.id, 40) || `edu_${idx + 1}`,
            institution: cleanText(item.institution, 120),
            degree: cleanText(item.degree, 120),
            field: cleanText(item.field, 100),
            yearRange: cleanText(item.yearRange, 40),
          }))
      : [],
    experience: Array.isArray(draft.experience)
      ? draft.experience
          .filter((item) => item && cleanText(item.role, 120) && cleanText(item.organization, 120))
          .slice(0, 12)
          .map((item, idx) => ({
            id: cleanText(item.id, 40) || `exp_${idx + 1}`,
            role: cleanText(item.role, 120),
            organization: cleanText(item.organization, 120),
            period: cleanText(item.period, 50),
            summary: cleanText(item.summary, 600),
          }))
      : [],
    projects: Array.isArray(draft.projects)
      ? draft.projects
          .filter((item) => item && cleanText(item.title, 120))
          .slice(0, 15)
          .map((item, idx) => ({
            id: cleanText(item.id, 40) || `proj_${idx + 1}`,
            title: cleanText(item.title, 120),
            summary: cleanText(item.summary, 600),
            techStack: Array.isArray(item.techStack)
              ? item.techStack.map((t) => cleanText(t, 40)).filter(Boolean).slice(0, 12)
              : [],
            repoUrl: cleanUrl(item.repoUrl) || '',
            demoUrl: cleanUrl(item.demoUrl) || '',
            status: cleanText(item.status, 40),
          }))
      : [],
    certifications: Array.isArray(draft.certifications)
      ? draft.certifications
          .filter((item) => item && cleanText(item.title, 140))
          .slice(0, 15)
          .map((item, idx) => ({
            id: cleanText(item.id, 40) || `cert_${idx + 1}`,
            title: cleanText(item.title, 140),
            issuer: cleanText(item.issuer, 120),
            issueDate: cleanText(item.issueDate, 40),
            credentialUrl: cleanUrl(item.credentialUrl) || '',
          }))
      : [],
    achievements: Array.isArray(draft.achievements)
      ? draft.achievements
          .filter((item) => item && cleanText(item.title, 140))
          .slice(0, 15)
          .map((item, idx) => ({
            id: cleanText(item.id, 40) || `ach_${idx + 1}`,
            title: cleanText(item.title, 140),
            date: cleanText(item.date, 40),
            description: cleanText(item.description, 400),
          }))
      : [],
    links: {
      linkedin: cleanUrl(draft.links?.linkedin) || '',
      github: cleanUrl(draft.links?.github) || '',
      portfolio: cleanUrl(draft.links?.portfolio) || '',
      website: cleanUrl(draft.links?.website) || '',
    },
    visibility: safeVisibility,
  };

  return payload;
}

/**
 * Strips hidden sections before displaying a public profile to external visitors.
 */
export function applyPublicVisibilityFilter(profile: PublicProfile): PublicProfile {
  const v = profile.visibility || DEFAULT_PUBLIC_VISIBILITY;
  return {
    ...profile,
    summary: v.summary ? profile.summary : '',
    skills: v.skills ? profile.skills || [] : [],
    education: v.education ? profile.education || [] : [],
    experience: v.experience ? profile.experience || [] : [],
    projects: v.projects ? profile.projects || [] : [],
    certifications: v.certifications ? profile.certifications || [] : [],
    achievements: v.achievements ? profile.achievements || [] : [],
    links: v.links
      ? profile.links || {}
      : { linkedin: '', github: '', portfolio: '', website: '' },
    industry: v.roleDetails ? profile.industry : '',
    companyDescription: v.roleDetails ? profile.companyDescription : '',
    mentoringAreas: v.roleDetails ? profile.mentoringAreas || [] : [],
    internshipTrack: v.roleDetails ? profile.internshipTrack : '',
    internshipDuration: v.roleDetails ? profile.internshipDuration : '',
  };
}

export async function checkSlugAvailability(
  rawSlug: string,
  currentUid?: string
): Promise<{ available: boolean; normalized: string; reason?: string }> {
  const check = validateProfileSlug(rawSlug);
  if (!check.valid) {
    return { available: false, normalized: check.normalized, reason: check.error };
  }
  const slugSnap = await getDoc(doc(db, 'publicProfileSlugs', check.normalized));
  if (!slugSnap.exists()) {
    return { available: true, normalized: check.normalized };
  }
  const ownerUid = slugSnap.data()?.uid;
  if (currentUid && ownerUid === currentUid) {
    return { available: true, normalized: check.normalized };
  }
  return {
    available: false,
    normalized: check.normalized,
    reason: 'This profile URL is already claimed by another user.',
  };
}

export async function fetchOwnPublicProfile(uid: string): Promise<PublicProfile | null> {
  const snap = await getDoc(doc(db, 'publicProfiles', uid));
  if (!snap.exists()) return null;
  return snap.data() as PublicProfile;
}

export async function fetchPublicProfileBySlug(rawSlug: string): Promise<PublicProfile | null> {
  const normalized = normalizeProfileSlug(rawSlug);
  if (!normalized) return null;

  const slugSnap = await getDoc(doc(db, 'publicProfileSlugs', normalized));
  if (!slugSnap.exists()) return null;

  const slugData = slugSnap.data();
  if (!slugData?.uid || slugData?.isPublished !== true) {
    return null;
  }

  const profileSnap = await getDoc(doc(db, 'publicProfiles', slugData.uid));
  if (!profileSnap.exists()) return null;

  const profile = profileSnap.data() as PublicProfile;
  if (profile.isPublished !== true) {
    return null;
  }

  return applyPublicVisibilityFilter(profile);
}

export async function savePublicProfile(params: {
  uid: string;
  role: CanonicalRole;
  draft: Partial<PublicProfile>;
  previousSlug?: string;
}): Promise<PublicProfile> {
  const { uid, role, draft, previousSlug } = params;
  const check = validateProfileSlug(draft.slug || '');
  if (!check.valid) {
    throw new Error(check.error || 'Invalid profile URL slug.');
  }

  const sanitized = buildPublicProfilePayload({ ...draft, slug: check.normalized }, uid, role);
  const newSlugRef = doc(db, 'publicProfileSlugs', sanitized.slug);
  const profileRef = doc(db, 'publicProfiles', uid);
  const userRef = doc(db, 'users', uid);
  const oldNormalized = previousSlug ? normalizeProfileSlug(previousSlug) : '';

  await runTransaction(db, async (tx) => {
    const newSlugDoc = await tx.get(newSlugRef);
    if (newSlugDoc.exists() && newSlugDoc.data()?.uid !== uid) {
      throw new Error('That profile URL is already taken. Please select a different slug.');
    }

    if (oldNormalized && oldNormalized !== sanitized.slug) {
      const oldSlugRef = doc(db, 'publicProfileSlugs', oldNormalized);
      const oldSlugDoc = await tx.get(oldSlugRef);
      if (oldSlugDoc.exists() && oldSlugDoc.data()?.uid === uid) {
        tx.delete(oldSlugRef);
      }
    }

    tx.set(
      newSlugRef,
      {
        uid,
        slug: sanitized.slug,
        isPublished: sanitized.isPublished,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    tx.set(
      profileRef,
      {
        ...sanitized,
        updatedAt: serverTimestamp(),
        createdAt: draft.createdAt || serverTimestamp(),
      },
      { merge: true }
    );

    tx.set(
      userRef,
      {
        publicProfileSlug: sanitized.slug,
        publicProfileEnabled: sanitized.isPublished,
        designation: sanitized.designation || '',
        organization: sanitized.organization || '',
        department: sanitized.department || '',
        photoUrl: sanitized.photoUrl || '',
        bannerUrl: sanitized.bannerUrl || '',
        skills: sanitized.skills,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  });

  void logActivity(
    sanitized.isPublished ? 'PUBLIC_PROFILE_PUBLISHED' : 'PUBLIC_PROFILE_UPDATED',
    uid,
    sanitized.slug,
    'user',
    `Public profile /profile/${sanitized.slug} (${sanitized.isPublished ? 'Published' : 'Draft'})`
  );

  return sanitized;
}

const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export async function uploadProfileAsset(
  uid: string,
  file: File,
  kind: 'avatar' | 'banner'
): Promise<string> {
  if (!ALLOWED_IMAGE_MIME.has(file.type)) {
    throw new Error('Only JPG, PNG, or WEBP images are supported.');
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error('Image size must be 5 MB or less.');
  }
  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
  const storageRef = ref(storage, `public-profiles/${uid}/${kind}_${Date.now()}.${ext}`);
  await uploadBytes(storageRef, file, { contentType: file.type });
  return getDownloadURL(storageRef);
}
