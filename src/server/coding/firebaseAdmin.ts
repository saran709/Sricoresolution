import type { Request } from 'express';
import { getApps, initializeApp, cert } from 'firebase-admin/app';
import { getFirestore, Timestamp, FieldValue } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';

let initialized = false;
let initError: string | null = null;

function ensureAdminInitialized(): boolean {
  if (initialized) return getApps().length > 0;
  initialized = true;

  if (getApps().length > 0) {
    return true;
  }

  try {
    const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
    if (rawJson) {
      const parsed = JSON.parse(rawJson);
      initializeApp({
        credential: cert(parsed),
        projectId: parsed.project_id || process.env.FIREBASE_PROJECT_ID || 'sri-core-solutions',
      });
      return true;
    }

    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
    const privateKeyRaw = process.env.FIREBASE_PRIVATE_KEY?.trim();
    if (clientEmail && privateKeyRaw) {
      initializeApp({
        credential: cert({
          projectId: process.env.FIREBASE_PROJECT_ID || 'sri-core-solutions',
          clientEmail,
          privateKey: privateKeyRaw.replace(/\\n/g, '\n'),
        }),
        projectId: process.env.FIREBASE_PROJECT_ID || 'sri-core-solutions',
      });
      return true;
    }

    initError =
      'Firebase Admin SDK is not configured. Set FIREBASE_SERVICE_ACCOUNT_JSON (or FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY) in server environment variables.';
    return false;
  } catch (err: any) {
    initError = `Failed to initialize Firebase Admin SDK: ${err?.message || 'invalid credentials'}`;
    return false;
  }
}

export function isAdminSdkConfigured(): boolean {
  return ensureAdminInitialized();
}

export function getAdminSdkInitError(): string | null {
  ensureAdminInitialized();
  return initError;
}

export function getAdminDb() {
  if (!ensureAdminInitialized()) return null;
  return getFirestore();
}

export function getAdminAuth() {
  if (!ensureAdminInitialized()) return null;
  return getAuth();
}

export interface VerifiedRequestUser {
  uid: string;
  email: string;
  name: string;
  role: string;
  isAdmin: boolean;
  isEvaluator: boolean;
}

const ADMIN_EMAILS = ['saranramesh709@gmail.com'];

export async function verifyFirebaseRequest(req: Request): Promise<VerifiedRequestUser | null> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return null;
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken) return null;

  const adminAuth = getAdminAuth();
  const adminDb = getAdminDb();
  if (!adminAuth || !adminDb) {
    return null;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    const email = (decoded.email || '').toLowerCase();
    const userSnap = await adminDb.collection('users').doc(decoded.uid).get();
    const userData = userSnap.exists ? userSnap.data() || {} : {};

    let role = String(userData.role || 'CANDIDATE').toUpperCase();
    if (ADMIN_EMAILS.includes(email)) {
      role = 'ADMINISTRATOR';
    }

    const isAdmin = role === 'ADMINISTRATOR' || role === 'ADMIN';
    const isEvaluator = isAdmin || role === 'MENTOR' || role === 'EVALUATOR';
    const fullName = `${userData.firstName || ''} ${userData.lastName || ''}`.trim()
      || decoded.name
      || email
      || 'Candidate';

    return {
      uid: decoded.uid,
      email: decoded.email || '',
      name: fullName,
      role,
      isAdmin,
      isEvaluator,
    };
  } catch {
    return null;
  }
}

export { Timestamp, FieldValue };
