import {
  UserCredential,
  getRedirectResult,
  signInWithPopup,
  signInWithRedirect,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, googleProvider } from './firebase';
import {
  completeInactivityVerification,
  computeVerificationExpiresAt,
  consumePendingInactivityReauth,
} from './verificationService';

const PENDING_GOOGLE_SIGNUP_ROLE_KEY = 'sricore_pending_google_role';

export type PublicSignupRole = 'INTERN_STUDENT' | 'CLIENT';

/**
 * Ensures a Firestore `users/{uid}` document exists for a Google-authenticated user,
 * respecting any role selected before a redirect or popup flow.
 */
export async function ensureGoogleUserDocument(
  user: UserCredential['user'],
  preferredRole?: PublicSignupRole
): Promise<'ADMIN' | PublicSignupRole> {
  const names = (user.displayName || '').trim().split(/\s+/).filter(Boolean);
  const userEmail = (user.email || '').toLowerCase().trim();
  const isAdminEmail = Boolean(
    (user.emailVerified || user.providerData?.some((p) => p.providerId === 'google.com')) &&
      userEmail === 'saranramesh709@gmail.com'
  );

  const storedRole = readPendingGoogleSignupRole();
  const requestedRole: PublicSignupRole = preferredRole || storedRole || 'INTERN_STUDENT';
  const assignedRole: 'ADMIN' | PublicSignupRole = isAdminEmail ? 'ADMIN' : requestedRole;

  try {
    const userRef = doc(db, 'users', user.uid);
    const existingSnap = await getDoc(userRef);
    if (!existingSnap.exists()) {
      const isVerified =
        Boolean(user.emailVerified) ||
        Boolean(user.providerData?.some((p) => p.providerId === 'google.com'));
      await setDoc(
        userRef,
        {
          uid: user.uid,
          email: user.email,
          firstName: names[0] || 'User',
          lastName: names.slice(1).join(' ') || '',
          role: isAdminEmail ? 'ADMINISTRATOR' : assignedRole,
          canonicalRole: assignedRole,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          isActive: isVerified,
          status: isVerified ? 'active' : 'pending_verification',
          emailVerified: isVerified,
          ...(isVerified
            ? {
                verifiedAt: serverTimestamp(),
                lastLoginAt: serverTimestamp(),
                lastReverifiedAt: serverTimestamp(),
              }
            : { verificationExpiresAt: computeVerificationExpiresAt() }),
        },
        { merge: true }
      );
    } else if (isAdminEmail) {
      await setDoc(
        userRef,
        {
          role: 'ADMINISTRATOR',
          canonicalRole: 'ADMIN',
          isActive: true,
          status: 'active',
          emailVerified: true,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
  } catch (err) {
    console.warn('Could not persist Google user document:', err);
  } finally {
    clearPendingGoogleSignupRole();
  }

  return assignedRole;
}

export function savePendingGoogleSignupRole(role: PublicSignupRole) {
  try {
    sessionStorage.setItem(PENDING_GOOGLE_SIGNUP_ROLE_KEY, role);
  } catch {
    // Ignore sessionStorage restrictions
  }
}

export function readPendingGoogleSignupRole(): PublicSignupRole | null {
  try {
    const raw = sessionStorage.getItem(PENDING_GOOGLE_SIGNUP_ROLE_KEY);
    if (raw === 'CLIENT' || raw === 'INTERN_STUDENT') {
      return raw;
    }
  } catch {
    // Ignore sessionStorage restrictions
  }
  return null;
}

export function clearPendingGoogleSignupRole() {
  try {
    sessionStorage.removeItem(PENDING_GOOGLE_SIGNUP_ROLE_KEY);
  } catch {
    // Ignore sessionStorage restrictions
  }
}

function isEmbeddedInIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function canUseRedirectFallback(): boolean {
  if (typeof window === 'undefined') return false;
  return !isEmbeddedInIframe();
}

/**
 * Explicit full-page redirect sign-in for browsers where an AdBlocker or
 * privacy shield intercepts OAuth popup windows.
 */
export async function signInWithGoogleRedirectFallback(options?: {
  preferredRole?: PublicSignupRole;
}): Promise<void> {
  if (options?.preferredRole) {
    savePendingGoogleSignupRole(options.preferredRole);
  }
  await signInWithRedirect(auth, googleProvider);
}

/**
 * Initiates Google Sign-In synchronously on the user click event using `signInWithPopup`
 * (using the pre-initialized `googleProvider` so the browser popup blocker does not trip).
 * If the browser, AdBlocker, or privacy shield blocks or immediately closes the popup,
 * automatically falls back to `signInWithRedirect` on top-level windows.
 */
export async function signInWithGoogleResilient(options?: {
  preferredRole?: PublicSignupRole;
}): Promise<{
  credential: UserCredential | null;
  redirecting: boolean;
}> {
  if (options?.preferredRole) {
    savePendingGoogleSignupRole(options.preferredRole);
  }

  const popupStartedAt = Date.now();

  try {
    const credential = await signInWithPopup(auth, googleProvider);
    await ensureGoogleUserDocument(credential.user, options?.preferredRole);
    return { credential, redirecting: false };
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
      if (!isEmbeddedInIframe()) {
        await signInWithRedirect(auth, googleProvider);
        return { credential: null, redirecting: true };
      }
    }
    throw err;
  }
}

/**
 * Resolves any pending `signInWithRedirect` result when the application reloads
 * after returning from Google OAuth.
 */
export async function resolveGoogleRedirectResult(): Promise<UserCredential | null> {
  try {
    const result = await getRedirectResult(auth);
    if (result?.user) {
      const pendingInactivity = consumePendingInactivityReauth();
      if (pendingInactivity === 'google') {
        await completeInactivityVerification(result.user, 'google_reauth');
      } else {
        await ensureGoogleUserDocument(result.user);
      }
      return result;
    }
  } catch (err) {
    console.warn('Google redirect resolution note:', err);
  }
  return null;
}
