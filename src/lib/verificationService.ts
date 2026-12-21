import {
  EmailAuthProvider,
  GoogleAuthProvider,
  User as FirebaseUser,
  applyActionCode,
  deleteUser,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  reauthenticateWithRedirect,
  sendEmailVerification,
  signOut,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { handleFirestoreError, OperationType } from './firebaseError';
import { logActivity } from './activityLogger';

export const VERIFICATION_WINDOW_HOURS = 12;
export const VERIFICATION_WINDOW_MS = VERIFICATION_WINDOW_HOURS * 60 * 60 * 1000;

export const INACTIVITY_VERIFICATION_DAYS = 5;
export const INACTIVITY_VERIFICATION_MS =
  INACTIVITY_VERIFICATION_DAYS * 24 * 60 * 60 * 1000;

export const INACTIVITY_EXEMPT_EMAILS = ['sricoresolution@gmail.com'] as const;

export const PENDING_INACTIVITY_REAUTH_KEY = 'sricore_pending_inactivity_reauth';

export type InactivityVerificationMethod = 'google_reauth' | 'password_reauth';

export function computeVerificationExpiresAt(fromMs = Date.now()): Timestamp {
  return Timestamp.fromMillis(fromMs + VERIFICATION_WINDOW_MS);
}

export function parseTimestampMs(value: unknown): number | null {
  if (!value) return null;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? null : parsed;
  }
  if (typeof value === 'object') {
    const obj = value as { toMillis?: () => number; toDate?: () => Date; seconds?: number };
    if (typeof obj.toMillis === 'function') return obj.toMillis();
    if (typeof obj.toDate === 'function') return obj.toDate().getTime();
    if (typeof obj.seconds === 'number') return obj.seconds * 1000;
  }
  return null;
}

export function getVerificationExpiresAtMs(
  profileData: Record<string, any> | null | undefined,
  authUser?: FirebaseUser | null
): number | null {
  const explicitExpiry = parseTimestampMs(profileData?.verificationExpiresAt);
  if (explicitExpiry !== null) return explicitExpiry;

  const createdMs =
    parseTimestampMs(profileData?.createdAt) ??
    (authUser?.metadata?.creationTime ? Date.parse(authUser.metadata.creationTime) : null);

  if (createdMs !== null && !Number.isNaN(createdMs)) {
    return createdMs + VERIFICATION_WINDOW_MS;
  }
  return null;
}

export function isProfilePendingVerification(
  profileData: Record<string, any> | null | undefined,
  authUser?: FirebaseUser | null
): boolean {
  if (!profileData) {
    return Boolean(authUser && !authUser.emailVerified);
  }
  if (profileData.status === 'pending_verification') return true;
  if (profileData.emailVerified === false) return true;
  return false;
}

export function isUnverifiedAccountExpired(
  profileData: Record<string, any> | null | undefined,
  authUser?: FirebaseUser | null,
  nowMs = Date.now()
): boolean {
  const isVerifiedInAuth = Boolean(authUser?.emailVerified);
  const isPending = isProfilePendingVerification(profileData, authUser);

  if (!isPending && (isVerifiedInAuth || !authUser)) {
    return false;
  }

  // If the account has already been verified in both Auth & Firestore, it cannot expire as unverified
  if (profileData?.status === 'active' && profileData?.isActive === true && profileData?.emailVerified === true) {
    return false;
  }

  const expiresAtMs = getVerificationExpiresAtMs(profileData, authUser);
  if (expiresAtMs === null) return false;
  return nowMs >= expiresAtMs;
}

/**
 * Sends a Firebase email verification link directing back to `/verify-email`.
 * Falls back to default Firebase handler if the continue URL domain is not allowlisted.
 */
export async function sendAccountVerificationLink(user: FirebaseUser): Promise<void> {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  if (origin) {
    try {
      await sendEmailVerification(user, {
        url: `${origin}/verify-email`,
        handleCodeInApp: false,
      });
      return;
    } catch (err: any) {
      const code = String(err?.code || '');
      if (
        code !== 'auth/invalid-continue-uri' &&
        code !== 'auth/unauthorized-continue-uri'
      ) {
        throw err;
      }
    }
  }
  await sendEmailVerification(user);
}

/**
 * Verifies an optional `oobCode` from Firebase's email verification link, reloads the
 * user's Auth token, and activates their Firestore profile (`isActive: true`, `status: 'active'`)
 * if still within the 12-hour window.
 */
export async function verifyAndActivateAccount(
  user: FirebaseUser,
  oobCode?: string | null
): Promise<{
  verified: boolean;
  activated: boolean;
  expired: boolean;
}> {
  if (oobCode) {
    await applyActionCode(auth, oobCode);
  }

  await user.reload();
  const refreshedUser = auth.currentUser || user;

  if (!refreshedUser.emailVerified) {
    return { verified: false, activated: false, expired: false };
  }

  // Force refresh the JWT ID token so `request.auth.token.email_verified == true` in Firestore Rules
  await refreshedUser.getIdToken(true);

  const userRef = doc(db, 'users', refreshedUser.uid);
  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${refreshedUser.uid}`, auth);
  }

  if (snap.exists()) {
    const data = snap.data();
    const expired =
      data.status === 'pending_verification' &&
      isUnverifiedAccountExpired({ ...data, emailVerified: false }, null);

    if (expired) {
      return { verified: true, activated: false, expired: true };
    }

    if (
      data.status === 'pending_verification' ||
      data.isActive === false ||
      data.emailVerified === false
    ) {
      try {
        await updateDoc(userRef, {
          isActive: true,
          status: 'active',
          emailVerified: true,
          verifiedAt: serverTimestamp(),
          lastLoginAt: serverTimestamp(),
          lastReverifiedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          verificationExpiresAt: deleteField(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${refreshedUser.uid}`, auth);
      }

      void logActivity(
        'USER_EMAIL_VERIFIED',
        refreshedUser.uid,
        refreshedUser.uid,
        'user',
        `Verified email and activated account for ${refreshedUser.email || refreshedUser.uid}`
      );
    }
  }

  return { verified: true, activated: true, expired: false };
}

/**
 * Deletes an expired unverified user from Firestore and Firebase Authentication.
 */
export async function deleteExpiredUnverifiedCurrentUser(user: FirebaseUser): Promise<void> {
  const userPath = `users/${user.uid}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid));
  } catch (err: any) {
    const msg = String(err?.message || '').toLowerCase();
    if (!msg.includes('not-found') && !msg.includes('no document')) {
      console.warn('Firestore cleanup for expired unverified user:', err);
    }
  }

  try {
    await deleteUser(user);
  } catch {
    // If `auth/requires-recent-login`, ensure the session is signed out so the unverified account remains blocked
    await signOut(auth).catch(() => {});
  }
  void userPath;
}

/**
 * Admin sweep: queries pending-verification users (bounded by limit(100)) and deletes any
 * whose 12-hour verification window has elapsed.
 */
export async function purgeExpiredUnverifiedUsers(
  adminUid: string
): Promise<{ checkedCount: number; deletedCount: number }> {
  const usersQuery = query(
    collection(db, 'users'),
    where('status', '==', 'pending_verification'),
    limit(100)
  );

  let snap;
  try {
    snap = await getDocs(usersQuery);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users', auth);
  }

  const nowMs = Date.now();
  const expiredDocs = snap.docs.filter((d) =>
    isUnverifiedAccountExpired(d.data(), null, nowMs)
  );

  if (expiredDocs.length === 0) {
    return { checkedCount: snap.size, deletedCount: 0 };
  }

  const batch = writeBatch(db);
  for (const docSnap of expiredDocs) {
    batch.delete(docSnap.ref);
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'users', auth);
  }

  void logActivity(
    'EXPIRED_UNVERIFIED_USERS_PURGED',
    adminUid,
    'users_collection',
    'user',
    `Automatically removed ${expiredDocs.length} unverified account(s) past the 12-hour verification window`
  );

  return { checkedCount: snap.size, deletedCount: expiredDocs.length };
}

export function formatRemainingVerificationTime(expiresAtMs: number | null, nowMs = Date.now()): string {
  if (!expiresAtMs) return '12h 00m';
  const diff = Math.max(0, expiresAtMs - nowMs);
  const totalSeconds = Math.floor(diff / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;
}

/**
 * Resolves the authoritative last-login timestamp (ms) used to evaluate the
 * 5-day inactivity verification policy across both Google and Email/Password users.
 * Prioritizes Firestore `lastLoginAt` so returning users who just signed back in
 * after >5 days are still detected and prompted to verify before unlocking access.
 */
export function getLastLoginTimestampMs(
  profileData: Record<string, any> | null | undefined,
  authUser?: FirebaseUser | null
): number | null {
  const fromProfile =
    parseTimestampMs(profileData?.lastLoginAt) ??
    parseTimestampMs(profileData?.lastReverifiedAt) ??
    parseTimestampMs(profileData?.verifiedAt) ??
    parseTimestampMs(profileData?.createdAt);

  if (fromProfile !== null) {
    return fromProfile;
  }

  // Fallback for offline/transient sessions before a Firestore profile snapshot exists
  const authLastSignIn = authUser?.metadata?.lastSignInTime
    ? Date.parse(authUser.metadata.lastSignInTime)
    : NaN;
  if (!Number.isNaN(authLastSignIn)) {
    return authLastSignIn;
  }

  return null;
}

export function isInactivityVerificationExempt(
  profileData: Record<string, any> | null | undefined,
  authUser?: FirebaseUser | null
): boolean {
  if (authUser) {
    const tokenEmail = (authUser.email || '').trim().toLowerCase();
    const isVerifiedProvider =
      Boolean(authUser.emailVerified) ||
      Boolean(authUser.providerData?.some((p) => p?.providerId === 'google.com'));
    return Boolean(
      tokenEmail &&
        isVerifiedProvider &&
        INACTIVITY_EXEMPT_EMAILS.includes(tokenEmail as (typeof INACTIVITY_EXEMPT_EMAILS)[number])
    );
  }

  const profileEmail =
    typeof profileData?.email === 'string' ? profileData.email.trim().toLowerCase() : '';
  return Boolean(
    profileEmail &&
      INACTIVITY_EXEMPT_EMAILS.includes(profileEmail as (typeof INACTIVITY_EXEMPT_EMAILS)[number])
  );
}

/**
 * Returns true when an active user (Google or Email/Password) has not logged in
 * for strictly more than 5 days and must complete identity re-verification.
 */
export function isInactivityVerificationRequired(
  profileData: Record<string, any> | null | undefined,
  authUser?: FirebaseUser | null,
  nowMs = Date.now()
): boolean {
  if (!profileData && !authUser) return false;

  if (isInactivityVerificationExempt(profileData, authUser)) {
    return false;
  }

  // Initial 12-hour email verification and suspended/disabled accounts use their own flows
  if (isProfilePendingVerification(profileData, authUser)) {
    return false;
  }
  if (profileData?.status === 'suspended' || profileData?.isActive === false) {
    return false;
  }

  const lastLoginMs = getLastLoginTimestampMs(profileData, authUser);
  if (lastLoginMs === null) {
    return false;
  }

  return nowMs - lastLoginMs > INACTIVITY_VERIFICATION_MS;
}

export function getInactivityDaysElapsed(
  profileData: Record<string, any> | null | undefined,
  authUser?: FirebaseUser | null,
  nowMs = Date.now()
): number {
  const lastLoginMs = getLastLoginTimestampMs(profileData, authUser);
  if (lastLoginMs === null) return 0;
  return Math.max(0, Math.floor((nowMs - lastLoginMs) / (24 * 60 * 60 * 1000)));
}

export function getLinkedAuthProviders(user: FirebaseUser | null | undefined): {
  hasGoogle: boolean;
  hasPassword: boolean;
  providerIds: string[];
} {
  const providerIds = (user?.providerData || [])
    .map((p) => p?.providerId)
    .filter((id): id is string => typeof id === 'string' && id.length > 0);

  return {
    hasGoogle: providerIds.includes('google.com'),
    hasPassword: providerIds.includes('password'),
    providerIds,
  };
}

function isEmbeddedInIframeSafe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function createGoogleReauthProvider(email?: string | null): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  const params: Record<string, string> = { prompt: 'select_account' };
  if (email) {
    params.login_hint = email;
  }
  provider.setCustomParameters(params);
  return provider;
}

export function markPendingInactivityReauth(method: 'google') {
  try {
    sessionStorage.setItem(PENDING_INACTIVITY_REAUTH_KEY, method);
  } catch {
    // Ignore storage restrictions
  }
}

export function consumePendingInactivityReauth(): string | null {
  try {
    const val = sessionStorage.getItem(PENDING_INACTIVITY_REAUTH_KEY);
    if (val) {
      sessionStorage.removeItem(PENDING_INACTIVITY_REAUTH_KEY);
    }
    return val;
  } catch {
    return null;
  }
}

/**
 * Persists successful 5-day inactivity verification after Firebase Auth has
 * freshly re-authenticated the user (updating server-signed `auth_time`).
 */
export async function completeInactivityVerification(
  user: FirebaseUser,
  method: InactivityVerificationMethod,
  daysInactive?: number
): Promise<void> {
  // Force refresh the ID token so Firestore Security Rules observe the fresh `auth_time`
  await user.getIdToken(true);

  const userRef = doc(db, 'users', user.uid);
  try {
    await updateDoc(userRef, {
      lastLoginAt: serverTimestamp(),
      lastReverifiedAt: serverTimestamp(),
      inactivityVerificationMethod: method,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`, auth);
  }

  const methodLabel = method === 'google_reauth' ? 'Google sign-in' : 'email & password';
  const daysDetail =
    typeof daysInactive === 'number' && daysInactive >= INACTIVITY_VERIFICATION_DAYS
      ? ` after ${daysInactive} day(s) of inactivity`
      : ' after >5 days of inactivity';

  void logActivity(
    'USER_INACTIVITY_REVERIFIED',
    user.uid,
    user.uid,
    'user',
    `Completed 5-day inactivity verification via ${methodLabel}${daysDetail}`
  );
}

/**
 * Re-authenticates an Email & Password user with their password and unlocks
 * their workspace after >5 days of inactivity.
 */
export async function reauthenticateUserWithPassword(
  user: FirebaseUser,
  password: string,
  daysInactive?: number
): Promise<void> {
  if (!user.email) {
    throw new Error('This account does not have an associated email address.');
  }
  if (!password) {
    throw new Error('Please enter your password to verify your identity.');
  }

  const credential = EmailAuthProvider.credential(user.email, password);
  await reauthenticateWithCredential(user, credential);
  await completeInactivityVerification(user, 'password_reauth', daysInactive);
}

/**
 * Re-authenticates a Google user with Google OAuth (popup with automatic redirect
 * fallback if blocked by browser extensions) and unlocks their workspace.
 */
export async function reauthenticateUserWithGoogle(
  user: FirebaseUser,
  daysInactive?: number
): Promise<{ redirecting: boolean }> {
  const provider = createGoogleReauthProvider(user.email);
  const popupStartedAt = Date.now();

  try {
    const result = await reauthenticateWithPopup(user, provider);
    if (result.user.uid !== user.uid) {
      throw new Error('Selected Google account does not match your signed-in account.');
    }
    await completeInactivityVerification(result.user, 'google_reauth', daysInactive);
    return { redirecting: false };
  } catch (err: any) {
    const code = String(err?.code || '');
    const elapsedMs = Date.now() - popupStartedAt;
    const isInstantBlockerClose = code === 'auth/popup-closed-by-user' && elapsedMs < 350;

    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment' ||
      code === 'auth/internal-error' ||
      isInstantBlockerClose
    ) {
      if (!isEmbeddedInIframeSafe()) {
        markPendingInactivityReauth('google');
        await reauthenticateWithRedirect(user, provider);
        return { redirecting: true };
      }
    }
    throw err;
  }
}

/**
 * Explicit full-page redirect re-authentication for Google users when popup
 * blockers interfere with popup verification.
 */
export async function reauthenticateUserWithGoogleRedirect(user: FirebaseUser): Promise<void> {
  const provider = createGoogleReauthProvider(user.email);
  markPendingInactivityReauth('google');
  await reauthenticateWithRedirect(user, provider);
}

