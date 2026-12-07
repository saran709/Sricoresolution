import { initializeApp, getApps, getApp } from "firebase/app";
import {
  initializeFirestore,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  memoryLocalCache,
  CACHE_SIZE_UNLIMITED,
  Firestore,
  doc,
  getDocFromServer,
} from "firebase/firestore";
import {
  getAuth,
  initializeAuth,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  inMemoryPersistence,
  browserPopupRedirectResolver,
  GoogleAuthProvider,
  Auth,
} from "firebase/auth";
import { getStorage } from "firebase/storage";

import appletConfig from "../../firebase-applet-config.json";

function resolveAuthDomain(): string {
  const configuredDomain =
    appletConfig.authDomain || import.meta.env.VITE_FIREBASE_AUTH_DOMAIN;

  if (
    typeof window !== "undefined" &&
    import.meta.env.VITE_FIREBASE_SAME_ORIGIN_AUTH_DOMAIN === "true" &&
    window.location.protocol === "https:" &&
    window.location.hostname !== "localhost" &&
    !window.location.hostname.endsWith(".local")
  ) {
    return window.location.host;
  }

  return configuredDomain;
}

export const firebaseConfig = {
  apiKey: appletConfig.apiKey || import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: resolveAuthDomain(),
  projectId: appletConfig.projectId || import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: appletConfig.storageBucket || import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: appletConfig.messagingSenderId || import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: appletConfig.appId || import.meta.env.VITE_FIREBASE_APP_ID,
  firestoreDatabaseId: appletConfig.firestoreDatabaseId || "(default)"
};

// Runtime config deliberately excludes measurementId so ad-blockers / tracking
// protection shields never flag core Firebase initialization as analytics.
const runtimeFirebaseConfig = {
  apiKey: firebaseConfig.apiKey,
  authDomain: firebaseConfig.authDomain,
  projectId: firebaseConfig.projectId,
  storageBucket: firebaseConfig.storageBucket,
  messagingSenderId: firebaseConfig.messagingSenderId,
  appId: firebaseConfig.appId,
};

// Initialize Firebase App
const app = getApps().length === 0 ? initializeApp(runtimeFirebaseConfig) : getApp();

// Initialize Firestore with resilient connection settings:
// - experimentalAutoDetectLongPolling automatically switches to HTTP long-polling when streaming WebChannel is blocked by proxy/iframe/adblockers
// - persistentLocalCache with unlimited cache size keeps IndexedDB hydrated across tabs and reloads
function initDb(): Firestore {
  const databaseId =
    firebaseConfig.firestoreDatabaseId && firebaseConfig.firestoreDatabaseId !== "(default)"
      ? firebaseConfig.firestoreDatabaseId
      : undefined;

  try {
    return initializeFirestore(app, {
      experimentalAutoDetectLongPolling: true,
      localCache: persistentLocalCache({
        cacheSizeBytes: CACHE_SIZE_UNLIMITED,
        tabManager: persistentMultipleTabManager()
      })
    }, databaseId);
  } catch {
    try {
      return initializeFirestore(app, {
        experimentalAutoDetectLongPolling: true,
        localCache: memoryLocalCache()
      }, databaseId);
    } catch {
      return getFirestore(app, databaseId);
    }
  }
}

export const db = initDb();

// Validate connection to Firestore on startup in browser environment
async function testConnection() {
  if (typeof window === "undefined") return;
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      console.error("Please check your Firebase configuration. The Firestore client is offline.");
    }
  }
}
void testConnection().catch(() => {});

// Initialize Auth with multi-tier persistence fallback so authentication continues
// working even when AdBlock / Brave Shields / strict privacy settings block IndexedDB or web storage.
function initAuth(): Auth {
  if (typeof window === "undefined") {
    return getAuth(app);
  }
  try {
    return initializeAuth(app, {
      persistence: [
        indexedDBLocalPersistence,
        browserLocalPersistence,
        browserSessionPersistence,
        inMemoryPersistence,
      ],
      popupRedirectResolver: browserPopupRedirectResolver,
    });
  } catch {
    return getAuth(app);
  }
}

export const auth = initAuth();
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Initialize Storage
export const storage = getStorage(app);
