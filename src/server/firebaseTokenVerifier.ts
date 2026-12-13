import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export interface FirebaseServerConfig {
  projectId: string;
  firestoreDatabaseId: string;
}

export interface VerifiedFirebaseToken {
  uid: string;
  sub: string;
  aud: string;
  iss: string;
  iat: number;
  exp: number;
  auth_time?: number;
  email?: string;
  email_verified?: boolean;
  role?: string;
  admin?: boolean;
  firebase?: {
    sign_in_provider?: string;
    identities?: Record<string, unknown>;
  };
  [key: string]: unknown;
}

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const MIN_CERT_TTL_MS = 60_000;
const MAX_CERT_TTL_MS = 6 * 60 * 60 * 1000;
const DEFAULT_CERT_TTL_MS = 60 * 60 * 1000;
const CLOCK_SKEW_SECONDS = 300;

let cachedServerConfig: FirebaseServerConfig | null = null;
let cachedCerts: Record<string, string> | null = null;
let cachedCertsExpiresAt = 0;
let inFlightCertFetch: Promise<Record<string, string>> | null = null;

/**
 * Safely resolves Firebase project/database configuration without relying on
 * bare JSON ESM imports (which fail under Node 20/22 ESM without import attributes
 * or in serverless environments where the root JSON file isn't traced).
 */
export function loadFirebaseServerConfig(): FirebaseServerConfig {
  if (cachedServerConfig) {
    return cachedServerConfig;
  }

  let fileProjectId = '';
  let fileDatabaseId = '';

  const candidatePaths = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
  ];

  for (const configPath of candidatePaths) {
    try {
      if (fs.existsSync(configPath)) {
        const raw = fs.readFileSync(configPath, 'utf8');
        const parsed = JSON.parse(raw) as {
          projectId?: string;
          firestoreDatabaseId?: string;
        };
        if (typeof parsed.projectId === 'string' && parsed.projectId.trim()) {
          fileProjectId = parsed.projectId.trim();
        }
        if (
          typeof parsed.firestoreDatabaseId === 'string' &&
          parsed.firestoreDatabaseId.trim()
        ) {
          fileDatabaseId = parsed.firestoreDatabaseId.trim();
        }
        break;
      }
    } catch {
      // Ignore unreadable config file and fall back to env/default values
    }
  }

  const projectId =
    (process.env.FIREBASE_PROJECT_ID || '').trim() ||
    fileProjectId ||
    'sri-core-solutions';

  const rawDbId =
    (process.env.FIRESTORE_DATABASE_ID || '').trim() ||
    fileDatabaseId ||
    '(default)';

  const firestoreDatabaseId =
    rawDbId && rawDbId !== '(default)' ? rawDbId : '(default)';

  cachedServerConfig = { projectId, firestoreDatabaseId };
  return cachedServerConfig;
}

function parseMaxAgeMs(cacheControlHeader: string | null): number {
  if (!cacheControlHeader) return DEFAULT_CERT_TTL_MS;
  const match = /max-age=(\d+)/i.exec(cacheControlHeader);
  if (!match) return DEFAULT_CERT_TTL_MS;
  const seconds = Number.parseInt(match[1], 10);
  if (!Number.isFinite(seconds) || seconds <= 0) return DEFAULT_CERT_TTL_MS;
  return Math.min(MAX_CERT_TTL_MS, Math.max(MIN_CERT_TTL_MS, seconds * 1000));
}

async function fetchGooglePublicCerts(
  forceRefresh = false
): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && cachedCerts && now < cachedCertsExpiresAt) {
    return cachedCerts;
  }

  if (inFlightCertFetch && !forceRefresh) {
    return inFlightCertFetch;
  }

  const fetchPromise = (async () => {
    const response = await fetch(GOOGLE_CERTS_URL, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(6000),
    });

    if (!response.ok) {
      throw new Error(
        `Failed to fetch Firebase public signing certificates (HTTP ${response.status}).`
      );
    }

    const certs = (await response.json()) as Record<string, string>;
    if (!certs || typeof certs !== 'object' || Object.keys(certs).length === 0) {
      throw new Error('Firebase public signing certificate map is empty.');
    }

    const ttlMs = parseMaxAgeMs(response.headers.get('cache-control'));
    cachedCerts = certs;
    cachedCertsExpiresAt = Date.now() + ttlMs;
    return certs;
  })();

  inFlightCertFetch = fetchPromise;
  try {
    return await fetchPromise;
  } finally {
    if (inFlightCertFetch === fetchPromise) {
      inFlightCertFetch = null;
    }
  }
}

function decodeBase64UrlJson<T>(segment: string, label: string): T {
  try {
    const jsonText = Buffer.from(segment, 'base64url').toString('utf8');
    return JSON.parse(jsonText) as T;
  } catch {
    throw new Error(`Malformed Firebase ID token ${label}.`);
  }
}

/**
 * Cryptographically verifies a Firebase Auth ID token (RS256) against Google's
 * official Firebase public X.509 certificates without requiring firebase-admin
 * or GCP IAM/service account credentials.
 */
export async function verifyFirebaseIdToken(
  idToken: string,
  expectedProjectId?: string
): Promise<VerifiedFirebaseToken> {
  const projectId = expectedProjectId || loadFirebaseServerConfig().projectId;
  const parts = idToken.split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    throw new Error(
      'Decoding Firebase ID token failed. Expected a valid 3-part JWT.'
    );
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: unknown; kid?: unknown }>(
    headerB64,
    'header'
  );

  if (header.alg !== 'RS256') {
    throw new Error('Firebase ID token has unsupported signing algorithm.');
  }
  if (typeof header.kid !== 'string' || !header.kid.trim()) {
    throw new Error('Firebase ID token is missing key ID ("kid") header.');
  }

  const payload = decodeBase64UrlJson<Record<string, unknown>>(
    payloadB64,
    'payload'
  );

  const nowSec = Math.floor(Date.now() / 1000);
  const exp = typeof payload.exp === 'number' ? payload.exp : Number.NaN;
  const iat = typeof payload.iat === 'number' ? payload.iat : Number.NaN;
  const authTime =
    typeof payload.auth_time === 'number' ? payload.auth_time : undefined;
  const aud = typeof payload.aud === 'string' ? payload.aud : '';
  const iss = typeof payload.iss === 'string' ? payload.iss : '';
  const sub = typeof payload.sub === 'string' ? payload.sub : '';

  if (!Number.isFinite(exp) || exp <= nowSec) {
    throw new Error('Firebase ID token has expired. Please sign in again.');
  }
  if (!Number.isFinite(iat) || iat > nowSec + CLOCK_SKEW_SECONDS) {
    throw new Error('Firebase ID token "iat" claim is invalid.');
  }
  if (authTime !== undefined && authTime > nowSec + CLOCK_SKEW_SECONDS) {
    throw new Error('Firebase ID token "auth_time" claim is invalid.');
  }
  if (aud !== projectId) {
    throw new Error(
      `Firebase ID token has incorrect "aud" claim. Expected "${projectId}".`
    );
  }
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;
  if (iss !== expectedIssuer) {
    throw new Error(
      `Firebase ID token has incorrect "iss" claim. Expected "${expectedIssuer}".`
    );
  }
  if (!sub || sub.length > 128) {
    throw new Error('Firebase ID token has invalid "sub" claim.');
  }

  let certs = await fetchGooglePublicCerts(false);
  let certPem = certs[header.kid];
  if (!certPem) {
    // Refresh once in case Google rotated signing certificates
    certs = await fetchGooglePublicCerts(true);
    certPem = certs[header.kid];
  }
  if (!certPem) {
    throw new Error(
      'Firebase ID token "kid" claim does not correspond to a known public key.'
    );
  }

  const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, 'utf8');
  const signature = Buffer.from(signatureB64, 'base64url');
  const publicKey = crypto.createPublicKey(certPem);
  const isValidSignature = crypto.verify(
    'RSA-SHA256',
    signingInput,
    publicKey,
    signature
  );

  if (!isValidSignature) {
    throw new Error('Firebase ID token has invalid cryptographic signature.');
  }

  return {
    ...payload,
    uid: sub,
    sub,
    aud,
    iss,
    iat,
    exp,
    ...(authTime !== undefined ? { auth_time: authTime } : {}),
  } as VerifiedFirebaseToken;
}
