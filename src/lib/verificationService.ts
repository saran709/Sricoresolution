import {
  User as FirebaseUser,
  applyActionCode,
  deleteUser,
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
