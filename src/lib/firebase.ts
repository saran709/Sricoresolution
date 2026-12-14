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

function isEmbeddedOrPreviewContext(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (window.self !== window.top) return true;
  } catch {
    return true;
  }
  return /\.run\.app$/i.test(window.location.hostname);
}

// Initialize Firestore with resilient connection settings:
// - Embedded iframes & preview hosts use experimentalForceLongPolling + memoryLocalCache
//   to avoid stalled streaming WebChannels and partitioned IndexedDB tab-lease timeouts.
// - Top-level browsers use experimentalAutoDetectLongPolling + persistentLocalCache
//   for offline-resilient multi-tab caching.
function initDb(): Firestore {
  const databaseId = firebaseConfig.firestoreDatabaseId || "(default)";
  const useForceLongPolling = isEmbeddedOrPreviewContext();

  if (useForceLongPolling) {
    try {
      return initializeFirestore(
        app,
        {
          experimentalForceLongPolling: true,
          experimentalLongPollingOptions: { timeoutSeconds: 30 },
          localCache: memoryLocalCache(),
        },
        databaseId
      );
    } catch {
      return getFirestore(app, databaseId);
    }
  }

  try {
    return initializeFirestore(
      app,
      {
        experimentalAutoDetectLongPolling: true,
        experimentalLongPollingOptions: { timeoutSeconds: 30 },
        localCache: persistentLocalCache({
          cacheSizeBytes: CACHE_SIZE_UNLIMITED,
          tabManager: persistentMultipleTabManager(),
        }),
      },
      databaseId
    );
  } catch {
    try {
      return initializeFirestore(
        app,
        {
          experimentalForceLongPolling: true,
          experimentalLongPollingOptions: { timeoutSeconds: 30 },
          localCache: memoryLocalCache(),
        },
        databaseId
      );
    } catch {
      return getFirestore(app, databaseId);
    }
  }
}

export const db = initDb();

// Validate connection to Firestore on startup in browser environment
async function testConnection() {
  if (typeof window === "undefined") return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return;

  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      // Retry once after a brief delay in case the initial transport handshake was still settling
      await new Promise((resolve) => setTimeout(resolve, 1500));
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      try {
        await getDocFromServer(doc(db, "test", "connection"));
        return;
      } catch (retryError) {
        if (
          retryError instanceof Error &&
          retryError.message.includes("the client is offline")
        ) {
          console.error(
            "Please check your Firebase configuration. The Firestore client is offline."
          );
        }
      }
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
