import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import { User as FirebaseUser, onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc, getDocFromCache, setDoc, collection, query, where, getDocs, onSnapshot, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import {
  clearPendingGoogleSignupRole,
  readPendingGoogleSignupRole,
  resolveGoogleRedirectResult,
} from '../lib/googleAuth';
import { UserRole } from '../types';
import { autoMarkEmployeeAttendance, getLocalDateString } from '../lib/attendanceService';
import { CanonicalRole, normalizeToCanonicalRole } from '../lib/rbac';
import { logActivity } from '../lib/activityLogger';
import {
  computeVerificationExpiresAt,
  deleteExpiredUnverifiedCurrentUser,
  getInactivityDaysElapsed,
  getLastLoginTimestampMs,
  getVerificationExpiresAtMs,
  isInactivityVerificationRequired,
  isUnverifiedAccountExpired,
  verifyAndActivateAccount,
} from '../lib/verificationService';

export interface UserProfile {
  uid: string;
  email: string;
  role: UserRole;
  canonicalRole?: CanonicalRole;
  firstName?: string;
  lastName?: string;
  photoUrl?: string;
  isActive?: boolean;
  status?: string;
  emailVerified?: boolean;
  verificationExpiresAt?: any;
  verifiedAt?: any;
  lastLoginAt?: any;
  lastReverifiedAt?: any;
  inactivityVerificationMethod?: string;
  permissionOverrides?: Record<string, boolean>;
  limitOverrides?: Record<string, any>;
  [key: string]: any;
}

interface AuthContextType {
  currentUser: FirebaseUser | null;
  userProfile: UserProfile | null;
  loading: boolean;
  profileLoading: boolean;
  isAdmin: boolean;
  isEmailVerified: boolean;
  isAccountActivated: boolean;
  requiresInactivityVerification: boolean;
  inactivityDaysElapsed: number;
  lastLoginAtMs: number | null;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  currentUser: null,
  userProfile: null,
  loading: true,
  profileLoading: true,
  isAdmin: false,
  isEmailVerified: false,
  isAccountActivated: false,
  requiresInactivityVerification: false,
  inactivityDaysElapsed: 0,
  lastLoginAtMs: null,
  refreshProfile: async () => {},
});

export const useAuth = () => useContext(AuthContext);

const ADMIN_EMAILS = ['saranramesh709@gmail.com'];
const LEGACY_PROFILE_STORAGE_KEY = 'sricore_active_profile';

function purgeLegacyProfileStorage(uid?: string) {
  try {
    localStorage.removeItem(LEGACY_PROFILE_STORAGE_KEY);
    if (uid) {
      localStorage.removeItem(`sricore_profile_${uid}`);
    }
    const keysToDelete: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && (key === LEGACY_PROFILE_STORAGE_KEY || key.startsWith('sricore_profile_'))) {
        keysToDelete.push(key);
      }
    }
    keysToDelete.forEach((key) => localStorage.removeItem(key));
  } catch {
    // Ignore storage access restrictions
  }
}

function isVerifiedBootstrapAdmin(user: FirebaseUser): boolean {
  const normalizedEmail = (user.email || '').toLowerCase().trim();
  const providerId = user.providerData?.[0]?.providerId;
  const isTrustedProvider =
    Boolean(user.emailVerified) || providerId === 'google.com';
  return Boolean(
    normalizedEmail &&
      isTrustedProvider &&
      !user.isAnonymous &&
      ADMIN_EMAILS.includes(normalizedEmail)
  );
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  // Keep authorization state strictly in memory; never hydrate roles or overrides from localStorage
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(true);

  useEffect(() => {
    purgeLegacyProfileStorage();
  }, []);

  const hydrateProfile = useCallback((user: FirebaseUser, rawData: any) => {
    const isConfiguredAdmin = isVerifiedBootstrapAdmin(user);

    const canonicalRole: CanonicalRole = isConfiguredAdmin
      ? 'ADMIN'
      : normalizeToCanonicalRole(rawData?.canonicalRole || rawData?.role);

    // Keep backward-compatible role value while exposing canonicalRole
    const effectiveRole: UserRole =
      canonicalRole === 'ADMIN'
        ? 'ADMINISTRATOR'
        : (canonicalRole as UserRole);

    const sanitizedOverrides =
      rawData?.permissionOverrides && typeof rawData.permissionOverrides === 'object'
        ? rawData.permissionOverrides
        : undefined;
    const sanitizedLimitOverrides =
      rawData?.limitOverrides && typeof rawData.limitOverrides === 'object'
        ? rawData.limitOverrides
        : undefined;

    const isPendingVerification =
      rawData?.status === 'pending_verification' ||
      (rawData?.emailVerified === false && !user.emailVerified);

    const profileData: UserProfile = {
      ...rawData,
      uid: user.uid,
      email: user.email || rawData?.email || '',
      role: effectiveRole,
      canonicalRole,
      isActive:
        rawData?.isActive !== false &&
        rawData?.status !== 'suspended' &&
        !isPendingVerification,
      status: rawData?.status || (isPendingVerification ? 'pending_verification' : 'active'),
      emailVerified:
        Boolean(user.emailVerified) ||
        Boolean(user.providerData?.some((p) => p.providerId === 'google.com')) ||
        rawData?.emailVerified !== false,
      ...(sanitizedOverrides ? { permissionOverrides: sanitizedOverrides } : {}),
      ...(sanitizedLimitOverrides ? { limitOverrides: sanitizedLimitOverrides } : {}),
    };

    setUserProfile(profileData);
    return profileData;
  }, []);

  const syncSessionSideEffects = useCallback((user: FirebaseUser, profileData: UserProfile) => {
    const todayStr = getLocalDateString();
    const loginSessionKey = `sricore_login_logged_${user.uid}_${todayStr}`;
    let loginLogged = false;
    try {
      loginLogged = Boolean(sessionStorage.getItem(loginSessionKey));
      if (!loginLogged) {
        sessionStorage.setItem(loginSessionKey, 'done');
      }
    } catch {
      // Ignore storage access errors under strict privacy/adblock shields
    }

    if (!loginLogged) {
      logActivity(
        'USER_LOGIN',
        user.uid,
        user.uid,
        'user',
        `Authenticated login session (${profileData.canonicalRole || profileData.role})`
      ).catch(() => {});
      setDoc(
        doc(db, 'users', user.uid),
        { lastLoginAt: serverTimestamp() },
        { merge: true }
      ).catch(() => {});
    }

    if (
      ['EMPLOYEE', 'MENTOR', 'INTERN_STUDENT', 'INTERN'].includes(
        profileData.canonicalRole || profileData.role
      )
    ) {
      const sessionKey = `sricore_att_checked_${user.uid}_${todayStr}`;
      let attendanceChecked = false;
      try {
        attendanceChecked = Boolean(sessionStorage.getItem(sessionKey));
        if (!attendanceChecked) {
          sessionStorage.setItem(sessionKey, 'done');
        }
      } catch {
        // Ignore storage access errors
      }
      if (!attendanceChecked) {
        autoMarkEmployeeAttendance(profileData).catch(() => {});
      }
    }
  }, []);

  const buildInMemoryFallbackRaw = useCallback((user: FirebaseUser) => {
    const isConfiguredAdmin = isVerifiedBootstrapAdmin(user);
    const displayNameParts = (user.displayName || '').trim().split(/\s+/).filter(Boolean);
    const pendingRole = readPendingGoogleSignupRole();
    const initialRole: CanonicalRole = isConfiguredAdmin
      ? 'ADMIN'
      : pendingRole || 'INTERN_STUDENT';
    const isTrustedVerified =
      Boolean(user.emailVerified) ||
      Boolean(user.providerData?.some((p) => p.providerId === 'google.com'));

    return {
      uid: user.uid,
      email: user.email || '',
      firstName: displayNameParts[0] || 'User',
      lastName: displayNameParts.slice(1).join(' ') || '',
      photoUrl: user.photoURL || '',
      role: isConfiguredAdmin ? 'ADMINISTRATOR' : initialRole,
      canonicalRole: initialRole,
      isActive: isTrustedVerified,
      status: isTrustedVerified ? 'active' : 'pending_verification',
      emailVerified: isTrustedVerified,
      ...(isTrustedVerified ? {} : { verificationExpiresAt: computeVerificationExpiresAt() }),
    };
  }, []);

  const resolveMissingProfile = useCallback(
    async (user: FirebaseUser) => {
      let rawData: any = null;
      const isConfiguredAdmin = isVerifiedBootstrapAdmin(user);

      // Only copy pre-provisioned profile records if user's email is verified
      if (user.email && user.emailVerified) {
        try {
          const q = query(collection(db, 'users'), where('email', '==', user.email.trim()));
          const querySnap = await getDocs(q);
          if (!querySnap.empty) {
            const candidateDoc = querySnap.docs[0].data();
            const candidateCanonical = normalizeToCanonicalRole(
              candidateDoc?.canonicalRole || candidateDoc?.role
            );
            // Never self-provision ADMIN from an unverified/legacy lookup unless verified bootstrap admin
            const safeRole: CanonicalRole =
              candidateCanonical === 'ADMIN' && !isConfiguredAdmin
                ? 'INTERN_STUDENT'
                : candidateCanonical;

            rawData = {
              firstName: candidateDoc?.firstName || '',
              lastName: candidateDoc?.lastName || '',
              phone: candidateDoc?.phone || '',
              photoUrl: candidateDoc?.photoUrl || '',
              email: user.email,
              role: safeRole,
              canonicalRole: safeRole,
              isActive: candidateDoc?.isActive !== false,
            };

            try {
              await setDoc(
                doc(db, 'users', user.uid),
                {
                  ...rawData,
                  uid: user.uid,
                  updatedAt: serverTimestamp(),
                },
                { merge: true }
              );
            } catch {}
          }
        } catch {}
      }

      if (rawData) {
        const profileData = hydrateProfile(user, rawData);
        if (!isInactivityVerificationRequired(rawData, user)) {
          syncSessionSideEffects(user, profileData);
        }
        return;
      }

      const displayNameParts = (user.displayName || '').split(' ');
      const pendingRole = readPendingGoogleSignupRole();
      const initialRole: CanonicalRole = isConfiguredAdmin
        ? 'ADMIN'
        : pendingRole || 'INTERN_STUDENT';
      const isTrustedVerified =
        Boolean(user.emailVerified) ||
        Boolean(user.providerData?.some((p) => p.providerId === 'google.com'));

      const fallbackRaw = {
        uid: user.uid,
        email: user.email || '',
        firstName: displayNameParts[0] || 'User',
        lastName: displayNameParts.slice(1).join(' ') || '',
        role: isConfiguredAdmin ? 'ADMINISTRATOR' : initialRole,
        canonicalRole: initialRole,
        isActive: isTrustedVerified,
        status: isTrustedVerified ? 'active' : 'pending_verification',
        emailVerified: isTrustedVerified,
        ...(isTrustedVerified ? {} : { verificationExpiresAt: computeVerificationExpiresAt() }),
      };

      try {
        await setDoc(
          doc(db, 'users', user.uid),
          {
            ...fallbackRaw,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
            ...(isTrustedVerified
              ? {
                  verifiedAt: serverTimestamp(),
                  lastLoginAt: serverTimestamp(),
                  lastReverifiedAt: serverTimestamp(),
                }
              : {}),
          },
          { merge: true }
        );
      } catch {}

      clearPendingGoogleSignupRole();
      hydrateProfile(user, fallbackRaw);
    },
    [hydrateProfile, syncSessionSideEffects]
  );

  const refreshProfile = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) return;
    setProfileLoading(true);
    try {
      const snap = await getDoc(doc(db, 'users', user.uid));
      if (snap.exists()) {
        const raw = snap.data();
        const profileData = hydrateProfile(user, raw);
        if (
          profileData.isActive !== false &&
          profileData.status !== 'pending_verification' &&
          !isInactivityVerificationRequired(raw, user)
        ) {
          syncSessionSideEffects(user, profileData);
        }
      } else {
        await resolveMissingProfile(user);
      }
    } catch {
      // Retain in-memory profile if transiently offline
    } finally {
      setProfileLoading(false);
    }
  }, [hydrateProfile, resolveMissingProfile, syncSessionSideEffects]);

  useEffect(() => {
    let profileUnsubscribe: (() => void) | null = null;
    let safetyTimer: number | null = null;
    let activeSessionToken = 0;

    void resolveGoogleRedirectResult().catch(() => {});

    const clearSafetyTimer = () => {
      if (safetyTimer !== null) {
        window.clearTimeout(safetyTimer);
        safetyTimer = null;
      }
    };

    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      activeSessionToken += 1;
      const currentToken = activeSessionToken;
      clearSafetyTimer();

      if (profileUnsubscribe) {
        profileUnsubscribe();
        profileUnsubscribe = null;
      }

      setCurrentUser(user);
      setLoading(false);

      if (!user) {
        setUserProfile(null);
        purgeLegacyProfileStorage();
        setProfileLoading(false);
        return;
      }

      // Remove any legacy localStorage profile cache to prevent DevTools tampering
      purgeLegacyProfileStorage(user.uid);
      setProfileLoading(true);

      let initialized = false;
      let settled = false;
      const isConfiguredAdmin = isVerifiedBootstrapAdmin(user);
      const userDocRef = doc(db, 'users', user.uid);

      const handleDocData = async (rawData: any) => {
        if (currentToken !== activeSessionToken) return;
        if (isUnverifiedAccountExpired(rawData, user)) {
          initialized = true;
          settled = true;
          clearSafetyTimer();
          setUserProfile(null);
          await deleteExpiredUnverifiedCurrentUser(user);
          return;
        }

        if (
          user.emailVerified &&
          (rawData.status === 'pending_verification' ||
            (rawData.isActive === false && rawData.emailVerified === false))
        ) {
          void verifyAndActivateAccount(user).catch(() => {});
        }

        if (
          !initialized &&
          isConfiguredAdmin &&
          rawData.role !== 'ADMINISTRATOR' &&
          rawData.role !== 'ADMIN'
        ) {
          setDoc(
            userDocRef,
            { role: 'ADMIN', canonicalRole: 'ADMIN', updatedAt: serverTimestamp() },
            { merge: true }
          ).catch(() => {});
        }

        const profileData = hydrateProfile(user, rawData);
        const needsInactivityVerify = isInactivityVerificationRequired(rawData, user);
        settled = true;
        clearSafetyTimer();
        if (
          !initialized &&
          !needsInactivityVerify &&
          profileData.isActive !== false &&
          profileData.status !== 'pending_verification'
        ) {
          initialized = true;
          syncSessionSideEffects(user, profileData);
        }
      };

      const fallbackHydrateWhenStreamBlocked = async () => {
        if (currentToken !== activeSessionToken || settled) return;
        try {
          const directSnap = await getDoc(userDocRef);
          if (currentToken !== activeSessionToken) return;
          if (directSnap.exists()) {
            await handleDocData(directSnap.data());
            return;
          }
          if (!initialized) {
            initialized = true;
            settled = true;
            clearSafetyTimer();
            await resolveMissingProfile(user);
            return;
          }
        } catch {
          try {
            const cachedSnap = await getDocFromCache(userDocRef);
            if (currentToken !== activeSessionToken) return;
            if (cachedSnap.exists()) {
              await handleDocData(cachedSnap.data());
              return;
            }
          } catch {
            // Firestore stream and cache both blocked/unavailable; fall back to in-memory auth profile
          }

          if (currentToken === activeSessionToken && !settled) {
            settled = true;
            clearSafetyTimer();
            hydrateProfile(user, buildInMemoryFallbackRaw(user));
          }
        } finally {
          if (currentToken === activeSessionToken) {
            setProfileLoading(false);
          }
        }
      };

      // Safety fallback: if an adblocker silently blocks Firestore WebChannel streaming,
      // resolve via one-time getDoc or in-memory auth profile so login never hangs.
      safetyTimer = window.setTimeout(() => {
        if (!settled && currentToken === activeSessionToken) {
          void fallbackHydrateWhenStreamBlocked();
        }
      }, 3500);

      // Parallel one-time read ensures fast hydration even if WebChannel streaming stalls
      void getDoc(userDocRef)
        .then(async (snap) => {
          if (currentToken !== activeSessionToken || settled) return;
          if (snap.exists()) {
            await handleDocData(snap.data());
            setProfileLoading(false);
          }
        })
        .catch(() => {
          // Let onSnapshot or safetyTimer handle fallback cleanly
        });

      // Single real-time subscription delivers both initial read & live RBAC updates
      profileUnsubscribe = onSnapshot(
        userDocRef,
        async (snap) => {
          if (currentToken !== activeSessionToken) return;
          try {
            if (snap.exists()) {
              await handleDocData(snap.data());
            } else if (!initialized) {
              initialized = true;
              settled = true;
              clearSafetyTimer();
              await resolveMissingProfile(user);
            }
          } finally {
            if (currentToken === activeSessionToken) {
              setProfileLoading(false);
            }
          }
        },
        () => {
          void fallbackHydrateWhenStreamBlocked();
        }
      );
    });

    return () => {
      activeSessionToken += 1;
      clearSafetyTimer();
      unsubscribeAuth();
      if (profileUnsubscribe) {
        profileUnsubscribe();
      }
    };
  }, [hydrateProfile, resolveMissingProfile, syncSessionSideEffects, buildInMemoryFallbackRaw]);

  const isEmailVerified = useMemo(() => {
    if (!currentUser) return false;
    if (currentUser.emailVerified) return true;
    if (currentUser.providerData?.some((p) => p.providerId === 'google.com')) return true;
    return Boolean(
      userProfile?.status === 'active' &&
        userProfile?.isActive === true &&
        userProfile?.emailVerified !== false
    );
  }, [currentUser, userProfile?.status, userProfile?.isActive, userProfile?.emailVerified]);

  const lastLoginAtMs = useMemo(
    () => getLastLoginTimestampMs(userProfile, currentUser),
    [userProfile, currentUser]
  );

  const requiresInactivityVerification = useMemo(() => {
    if (!currentUser || !userProfile) return false;
    return isInactivityVerificationRequired(userProfile, currentUser);
  }, [currentUser, userProfile]);

  const inactivityDaysElapsed = useMemo(() => {
    if (!currentUser || !userProfile) return 0;
    return getInactivityDaysElapsed(userProfile, currentUser);
  }, [currentUser, userProfile]);

  const isAccountActivated = useMemo(
    () =>
      Boolean(
        currentUser &&
          userProfile &&
          userProfile.isActive !== false &&
          userProfile.status !== 'pending_verification' &&
          userProfile.status !== 'suspended' &&
          isEmailVerified &&
          !requiresInactivityVerification
      ),
    [currentUser, userProfile, isEmailVerified, requiresInactivityVerification]
  );

  const isAdmin = useMemo(
    () =>
      isAccountActivated &&
      (userProfile?.role === 'ADMINISTRATOR' ||
        userProfile?.role === 'ADMIN' ||
        userProfile?.canonicalRole === 'ADMIN'),
    [isAccountActivated, userProfile?.role, userProfile?.canonicalRole]
  );

  // Schedule automatic deletion at the exact 12-hour deadline if an unverified user remains signed in
  useEffect(() => {
    if (!currentUser || isAccountActivated || requiresInactivityVerification) return;
    if (
      userProfile?.status !== 'pending_verification' &&
      userProfile?.emailVerified !== false
    ) {
      return;
    }

    const expiresAtMs = getVerificationExpiresAtMs(userProfile, currentUser);
    if (!expiresAtMs) return;

    const remainingMs = Math.max(0, expiresAtMs - Date.now());
    // Cap setTimeout to 24h max safe delay (12h is well within 32-bit int)
    const timer = window.setTimeout(() => {
      void (async () => {
        const activeUser = auth.currentUser;
        if (!activeUser) return;
        await activeUser.reload().catch(() => {});
        if (!activeUser.emailVerified) {
          setUserProfile(null);
          await deleteExpiredUnverifiedCurrentUser(activeUser);
        }
      })();
    }, remainingMs);

    return () => window.clearTimeout(timer);
  }, [currentUser, userProfile, isAccountActivated, requiresInactivityVerification]);

  const value = useMemo<AuthContextType>(
    () => ({
      currentUser,
      userProfile,
      loading,
      profileLoading,
      isAdmin,
      isEmailVerified,
      isAccountActivated,
      requiresInactivityVerification,
      inactivityDaysElapsed,
      lastLoginAtMs,
      refreshProfile,
    }),
    [
      currentUser,
      userProfile,
      loading,
      profileLoading,
      isAdmin,
      isEmailVerified,
      isAccountActivated,
      requiresInactivityVerification,
      inactivityDaysElapsed,
      lastLoginAtMs,
      refreshProfile,
    ]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};
