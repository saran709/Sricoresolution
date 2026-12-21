import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  INACTIVITY_EXEMPT_EMAILS,
  INACTIVITY_VERIFICATION_DAYS,
  INACTIVITY_VERIFICATION_MS,
  getInactivityDaysElapsed,
  getLastLoginTimestampMs,
  getLinkedAuthProviders,
  isInactivityVerificationExempt,
  isInactivityVerificationRequired,
  isUnverifiedAccountExpired,
} from '../src/lib/verificationService';

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 14, 12, 0, 0);

function makeAuthUser(overrides: {
  email?: string;
  emailVerified?: boolean;
  providerIds?: string[];
  lastSignInTime?: string;
}): any {
  return {
    uid: 'test-user-1',
    email: overrides.email ?? 'user@example.com',
    emailVerified: overrides.emailVerified ?? true,
    providerData: (overrides.providerIds ?? ['password']).map((providerId) => ({ providerId })),
    metadata: {
      lastSignInTime: overrides.lastSignInTime ?? new Date(NOW).toUTCString(),
    },
  };
}

assert.equal(INACTIVITY_VERIFICATION_DAYS, 5);
assert.equal(INACTIVITY_VERIFICATION_MS, 5 * DAY_MS);

// 1. Google user active 2 days ago -> no verification required
{
  const user = makeAuthUser({ providerIds: ['google.com'] });
  const profile = { status: 'active', isActive: true, emailVerified: true, lastLoginAt: NOW - 2 * DAY_MS };
  assert.equal(isInactivityVerificationRequired(profile, user, NOW), false);
  assert.equal(getInactivityDaysElapsed(profile, user, NOW), 2);
}

// 2. Google user inactive exactly 5 days -> still within 5-day boundary
{
  const user = makeAuthUser({ providerIds: ['google.com'] });
  const profile = { status: 'active', isActive: true, emailVerified: true, lastLoginAt: NOW - 5 * DAY_MS };
  assert.equal(isInactivityVerificationRequired(profile, user, NOW), false);
}

// 3. Google user inactive 5 days + 1 second -> MUST verify
{
  const user = makeAuthUser({ providerIds: ['google.com'] });
  const profile = { status: 'active', isActive: true, emailVerified: true, lastLoginAt: NOW - (5 * DAY_MS + 1000) };
  assert.equal(isInactivityVerificationRequired(profile, user, NOW), true);
  assert.equal(getInactivityDaysElapsed(profile, user, NOW), 5);
}

// 4. Returning Email/Password user inactive 7 days who JUST signed in on /login (auth lastSignInTime = NOW) -> MUST still verify
{
  const user = makeAuthUser({
    providerIds: ['password'],
    lastSignInTime: new Date(NOW).toUTCString(),
  });
  const profile = {
    status: 'active',
    isActive: true,
    emailVerified: true,
    lastLoginAt: { toMillis: () => NOW - 7 * DAY_MS },
  };
  assert.equal(getLastLoginTimestampMs(profile, user), NOW - 7 * DAY_MS);
  assert.equal(isInactivityVerificationRequired(profile, user, NOW), true);
  assert.equal(getInactivityDaysElapsed(profile, user, NOW), 7);
}

// 5. Returning Google user inactive 6 days who JUST signed in on /login -> MUST still verify
{
  const user = makeAuthUser({
    providerIds: ['google.com'],
    lastSignInTime: new Date(NOW).toUTCString(),
  });
  const profile = {
    status: 'active',
    isActive: true,
    emailVerified: true,
    lastLoginAt: { seconds: Math.floor((NOW - 6 * DAY_MS) / 1000) },
  };
  assert.equal(isInactivityVerificationRequired(profile, user, NOW), true);
  assert.equal(getInactivityDaysElapsed(profile, user, NOW), 6);
}

// 6. Pending initial email verification user -> stays on 12-hour email verification flow
{
  const user = makeAuthUser({ providerIds: ['password'], emailVerified: false });
  const profile = {
    status: 'pending_verification',
    isActive: false,
    emailVerified: false,
    createdAt: NOW - 10 * DAY_MS,
  };
  assert.equal(isInactivityVerificationRequired(profile, user, NOW), false);
}

// 7. Suspended user -> stays suspended, cannot bypass via inactivity verification
{
  const user = makeAuthUser({ providerIds: ['google.com'] });
  const profile = {
    status: 'suspended',
    isActive: false,
    emailVerified: true,
    lastLoginAt: NOW - 10 * DAY_MS,
  };
  assert.equal(isInactivityVerificationRequired(profile, user, NOW), false);
}

// 8. Linked provider detection
{
  const googleOnly = getLinkedAuthProviders(makeAuthUser({ providerIds: ['google.com'] }));
  assert.equal(googleOnly.hasGoogle, true);
  assert.equal(googleOnly.hasPassword, false);

  const passwordOnly = getLinkedAuthProviders(makeAuthUser({ providerIds: ['password'] }));
  assert.equal(passwordOnly.hasGoogle, false);
  assert.equal(passwordOnly.hasPassword, true);

  const dualLinked = getLinkedAuthProviders(makeAuthUser({ providerIds: ['google.com', 'password'] }));
  assert.equal(dualLinked.hasGoogle, true);
  assert.equal(dualLinked.hasPassword, true);
}

// 9. CEO email (sricoresolution@gmail.com) is excluded from 5-day inactivity verification (Google & Email/Password)
{
  assert.ok(INACTIVITY_EXEMPT_EMAILS.includes('sricoresolution@gmail.com'));
  const ceoGoogleUser = makeAuthUser({ email: 'sricoresolution@gmail.com', providerIds: ['google.com'] });
  const ceoPasswordUser = makeAuthUser({ email: 'SricoreSolution@gmail.com', providerIds: ['password'], emailVerified: true });
  const oldProfile = {
    email: 'sricoresolution@gmail.com',
    status: 'active',
    isActive: true,
    emailVerified: true,
    lastLoginAt: NOW - 30 * DAY_MS,
  };
  assert.equal(isInactivityVerificationExempt(oldProfile, ceoGoogleUser), true);
  assert.equal(isInactivityVerificationRequired(oldProfile, ceoGoogleUser, NOW), false);
  assert.equal(isInactivityVerificationExempt(oldProfile, ceoPasswordUser), true);
  assert.equal(isInactivityVerificationRequired(oldProfile, ceoPasswordUser, NOW), false);
  assert.equal(isInactivityVerificationRequired(oldProfile, undefined, NOW), false);

  // CEO account cannot be purged by the 12-hour expiration window
  assert.equal(
    isUnverifiedAccountExpired(
      { email: 'sricoresolution@gmail.com', status: 'pending_verification' },
      null,
      NOW + 100 * DAY_MS
    ),
    false
  );
}

// 10. Verify Firestore Security Rules enforce 5-day inactivity + fresh server-signed auth_time + CEO exclusion & Bootstrap Admin
{
  const rulesText = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  assert.match(rulesText, /duration\.value\(5,\s*'d'\)/);
  assert.match(rulesText, /function\s+hasRecentReauth\(\)/);
  assert.match(rulesText, /request\.auth\.token\.auth_time/);
  assert.match(rulesText, /inactivityVerificationMethod/);
  assert.match(rulesText, /'google_reauth',\s*'password_reauth'/);
  assert.match(rulesText, /function\s+isCeoInactivityExempt\(\)/);
  assert.match(rulesText, /sricoresolution@gmail\.com/);

  // Verify isVerifiedBootstrapAdmin() recognizes the CEO email
  assert.match(
    rulesText,
    /function\s+isVerifiedBootstrapAdmin\(\)\s*\{[\s\S]*?'sricoresolution@gmail\.com'/
  );

  const storageRules = fs.readFileSync(path.resolve(process.cwd(), 'storage.rules'), 'utf8');
  assert.match(storageRules, /sricoresolution@gmail\.com/);
}

console.log('All 5-day inactivity verification tests passed!');
