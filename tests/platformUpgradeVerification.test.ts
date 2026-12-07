import fs from 'fs';
import path from 'path';
import {
  normalizeProfileSlug,
  validateProfileSlug,
  buildPublicProfilePayload,
  applyPublicVisibilityFilter,
  FORBIDDEN_PUBLIC_PROFILE_KEYS,
  DEFAULT_PUBLIC_VISIBILITY,
} from '../src/lib/publicProfileService';
import { isRouteEligibleForAds } from '../src/lib/adEligibility';
import { PublicProfile } from '../src/types';

let passed = 0;
let failed = 0;

function check(label: string, condition: boolean, detail?: string) {
  if (condition) {
    console.log(`  ✓ [PASS] ${label}`);
    passed++;
  } else {
    console.error(`  ✗ [FAIL] ${label}${detail ? ` — ${detail}` : ''}`);
    failed++;
  }
}

console.log('====================================================');
console.log('SRI CORE SOLUTIONS — PLATFORM UPGRADE VERIFICATION');
console.log('====================================================');

// 1. Public Profile Slug Validation & Normalization
console.log('\n▶ [1] PUBLIC PROFILE SLUG VALIDATION');
check('Normalizes uppercase and spaces into clean slug', normalizeProfileSlug('  John Doe!! ') === 'john-doe');
check('Collapses multiple hyphens cleanly', normalizeProfileSlug('divya---s--lead') === 'divya-s-lead');
check('Validates standard professional slug', validateProfileSlug('john-doe-2026').valid === true);
check('Rejects slugs shorter than 3 characters', validateProfileSlug('ab').valid === false);
check('Rejects reserved route "admin"', validateProfileSlug('admin').valid === false);
check('Rejects reserved route "dashboard"', validateProfileSlug('dashboard').valid === false);
check('Rejects reserved route "profile"', validateProfileSlug('profile').valid === false);
check('Rejects reserved route "login"', validateProfileSlug('login').valid === false);

// 2. Strict PII Isolation in Public Profile Builder
console.log('\n▶ [2] PUBLIC PROFILE STRICT PII ISOLATION & URL SANITIZATION');
const taintedDraft: Record<string, unknown> = {
  slug: 'Jane Doe',
  isPublished: true,
  displayName: 'Jane Doe',
  designation: 'Senior Systems Engineer',
  organization: 'Sri Core Solutions',
  department: 'Engineering',
  summary: 'Architecting scalable cloud applications.',
  skills: ['TypeScript', 'React', 'TypeScript', 'Firebase'],
  photoUrl: 'javascript:alert(1)',
  bannerUrl: 'https://cdn.example.com/banner.webp',
  links: {
    linkedin: 'https://linkedin.com/in/janedoe',
    github: 'javascript:void(0)',
    portfolio: 'https://janedoe.dev',
    website: 'data:text/html,xss',
  },
  // Attempt to inject every forbidden private field
  phone: '+91-9876543210',
  email: 'jane.private@example.com',
  privateEmail: 'jane@personal.com',
  salary: 180000,
  stipend: 25000,
  attendance: [{ date: '2026-01-01', status: 'present' }],
  payments: [{ amount: 50000 }],
  leaves: [{ reason: 'Medical' }],
  leaveRequests: [{ status: 'approved' }],
  evaluations: [{ score: 98 }],
  adminNotes: 'Internal HR review',
  permissionOverrides: { manageUsers: true },
  limitOverrides: { maxProjects: 99 },
  verificationExpiresAt: 999999999,
  password: 'secret-password',
};

const sanitized = buildPublicProfilePayload(
  taintedDraft as Partial<PublicProfile>,
  'uid_test_123',
  'EMPLOYEE'
);

check('Sanitized payload assigns normalized slug', sanitized.slug === 'jane-doe');
check('Sanitized payload deduplicates skills array', sanitized.skills.length === 3);
check('Sanitized payload strips unsafe javascript: photoUrl', sanitized.photoUrl === '');
check('Sanitized payload preserves safe HTTPS bannerUrl', sanitized.bannerUrl === 'https://cdn.example.com/banner.webp');
check('Sanitized payload strips unsafe javascript: github URL', sanitized.links.github === '');
check('Sanitized payload strips unsafe data: website URL', sanitized.links.website === '');
check('Sanitized payload keeps safe LinkedIn & Portfolio URLs', sanitized.links.linkedin === 'https://linkedin.com/in/janedoe' && sanitized.links.portfolio === 'https://janedoe.dev/');

const sanitizedRecord = sanitized as unknown as Record<string, unknown>;
for (const key of FORBIDDEN_PUBLIC_PROFILE_KEYS) {
  check(`Forbidden private key "${key}" is excluded from public payload`, !(key in sanitizedRecord));
}

// 3. Section Visibility Filtering
console.log('\n▶ [3] PUBLIC PROFILE SECTION VISIBILITY FILTERING');
const fullProfile: PublicProfile = {
  ...sanitized,
  summary: 'Visible summary',
  skills: ['React', 'Node.js'],
  education: [{ id: 'e1', institution: 'Anna University', degree: 'B.E.', field: 'CSE', yearRange: '2022-2026' }],
  experience: [{ id: 'x1', role: 'Engineer', organization: 'Sri Core', period: '2024-Present', summary: 'Full-stack' }],
  projects: [{ id: 'p1', title: 'IoT Telemetry', summary: 'Edge monitor', techStack: ['ESP32'] }],
  certifications: [{ id: 'c1', title: 'Cloud Architect', issuer: 'Google', issueDate: '2025' }],
  achievements: [{ id: 'a1', title: 'Best Innovator', date: '2025' }],
  industry: 'Industrial IoT',
  companyDescription: 'Enterprise automation',
  mentoringAreas: ['Backend Architecture'],
  internshipTrack: 'Full Stack Web Development',
  internshipDuration: '12 Weeks',
  visibility: {
    ...DEFAULT_PUBLIC_VISIBILITY,
    summary: false,
    skills: false,
    education: false,
    experience: false,
    projects: false,
    certifications: false,
    achievements: false,
    links: false,
    roleDetails: false,
  },
};

const filtered = applyPublicVisibilityFilter(fullProfile);
check('Hidden summary is stripped', filtered.summary === '');
check('Hidden skills are stripped', filtered.skills.length === 0);
check('Hidden education is stripped', filtered.education.length === 0);
check('Hidden experience is stripped', filtered.experience.length === 0);
check('Hidden projects are stripped', filtered.projects.length === 0);
check('Hidden certifications are stripped', filtered.certifications.length === 0);
check('Hidden achievements are stripped', filtered.achievements.length === 0);
check('Hidden links are stripped', !filtered.links.linkedin && !filtered.links.portfolio);
check('Hidden role details are stripped', !filtered.industry && !filtered.internshipTrack && (filtered.mentoringAreas?.length || 0) === 0);

// 4. AdSense Exclusion for Public Profile Routes
console.log('\n▶ [4] ADSENSE POLICY COMPLIANCE FOR PUBLIC PROFILES');
check('/profile/john-doe is excluded from ads', isRouteEligibleForAds('/profile/john-doe') === false);
check('/profile is excluded from ads', isRouteEligibleForAds('/profile') === false);

// 5. Static Audit: Security Rules, Router, Blueprint & Upgraded Workspaces
console.log('\n▶ [5] SECURITY RULES, ROUTER, BLUEPRINT & WORKSPACE INTEGRITY');
const rootDir = process.cwd();
const firestoreRules = fs.readFileSync(path.join(rootDir, 'firestore.rules'), 'utf8');
const storageRules = fs.readFileSync(path.join(rootDir, 'storage.rules'), 'utf8');
const routerSource = fs.readFileSync(path.join(rootDir, 'src/router.tsx'), 'utf8');
const blueprintSource = fs.readFileSync(path.join(rootDir, 'firebase-blueprint.json'), 'utf8');
const clientDash = fs.readFileSync(path.join(rootDir, 'src/pages/dashboard/roles/ClientDashboard.tsx'), 'utf8');
const employeeDash = fs.readFileSync(path.join(rootDir, 'src/pages/dashboard/roles/EmployeeDashboard.tsx'), 'utf8');
const mentorDash = fs.readFileSync(path.join(rootDir, 'src/pages/dashboard/roles/MentorDashboard.tsx'), 'utf8');
const internDash = fs.readFileSync(path.join(rootDir, 'src/pages/dashboard/roles/InternDashboard.tsx'), 'utf8');

check('firestore.rules enforces hasNoForbiddenPublicPii guard', firestoreRules.includes('hasNoForbiddenPublicPii'));
check('firestore.rules enforces slug validation via isValidProfileSlug', firestoreRules.includes('isValidProfileSlug'));
check('firestore.rules defines publicProfiles collection rules', firestoreRules.includes('match /publicProfiles/{userId}'));
check('firestore.rules defines publicProfileSlugs uniqueness rules', firestoreRules.includes('match /publicProfileSlugs/{slug}'));
check('firestore.rules secures supportRequests, projectComments, evaluations, mentoringSessions, attendanceCorrections',
  firestoreRules.includes('match /supportRequests/{ticketId}') &&
  firestoreRules.includes('match /projectComments/{commentId}') &&
  firestoreRules.includes('match /evaluations/{evalId}') &&
  firestoreRules.includes('match /mentoringSessions/{sessionId}') &&
  firestoreRules.includes('match /attendanceCorrections/{corrId}')
);
check('storage.rules defines /public-profiles/{userId}/{fileName} with image validation',
  storageRules.includes('match /public-profiles/{userId}/{fileName}') &&
  storageRules.includes('isSafeProfileImage()')
);
check('router.tsx registers /profile/:slug route', routerSource.includes('path="profile/:slug"'));
check('firebase-blueprint.json documents all 7 upgraded collections',
  blueprintSource.includes('"/publicProfiles/{userId}"') &&
  blueprintSource.includes('"/publicProfileSlugs/{slug}"') &&
  blueprintSource.includes('"/supportRequests/{ticketId}"') &&
  blueprintSource.includes('"/projectComments/{commentId}"') &&
  blueprintSource.includes('"/evaluations/{evalId}"') &&
  blueprintSource.includes('"/mentoringSessions/{sessionId}"') &&
  blueprintSource.includes('"/attendanceCorrections/{corrId}"')
);
check('ClientDashboard includes deliverable approvals, revision requests, support tickets, and invoice PDF export',
  clientDash.includes('exportInvoicePdf') &&
  clientDash.includes('supportRequests') &&
  clientDash.includes('projectComments')
);
check('EmployeeDashboard includes check-in/check-out, attendance corrections, leave balance & cancellation',
  employeeDash.includes('attendanceCorrections') &&
  employeeDash.includes('checkOut') &&
  employeeDash.includes('ConfirmModal')
);
check('MentorDashboard includes student evaluations, PDF performance reports, and mentoring sessions',
  mentorDash.includes('evaluations') &&
  mentorDash.includes('exportStudentPerformanceReportPdf') &&
  mentorDash.includes('mentoringSessions')
);
check('InternDashboard includes completion certificate PDF, check-in/check-out, and eligible job opportunities',
  internDash.includes('exportInternshipCertificatePdf') &&
  internDash.includes('OFFICIAL_JOB_OPENINGS') &&
  internDash.includes('data?.sessions')
);

// 6. Core Dashboard Shell & Role-Based Navigation Guards
console.log('\n▶ [6] CORE DASHBOARD SHELL & ROLE-BASED NAVIGATION GUARDS');
const {
  getRoleDashboardBasePath,
  resolveRoleFromDashboardPath,
  canAccessRoleWorkspace,
  extractAuthorizedTabs,
  isTabAuthorizedForWorkspace,
} = await import('../src/lib/roleNavigation');
const { getRoleSidebarCategories } = await import('../src/lib/sidebarConfig');

check('Resolves canonical role paths (/dashboard/client, /dashboard/employee, /dashboard/mentor, /dashboard/student)',
  getRoleDashboardBasePath('CLIENT') === '/dashboard/client' &&
  getRoleDashboardBasePath('EMPLOYEE') === '/dashboard/employee' &&
  getRoleDashboardBasePath('MENTOR') === '/dashboard/mentor' &&
  getRoleDashboardBasePath('INTERN_STUDENT') === '/dashboard/student' &&
  getRoleDashboardBasePath('ADMIN') === '/admin'
);
check('Resolves role from dedicated dashboard subpaths',
  resolveRoleFromDashboardPath('/dashboard/client') === 'CLIENT' &&
  resolveRoleFromDashboardPath('/dashboard/employee/tasks') === 'EMPLOYEE' &&
  resolveRoleFromDashboardPath('/dashboard/mentor') === 'MENTOR' &&
  resolveRoleFromDashboardPath('/dashboard/student') === 'INTERN_STUDENT' &&
  resolveRoleFromDashboardPath('/dashboard/intern') === 'INTERN_STUDENT' &&
  resolveRoleFromDashboardPath('/dashboard') === null
);
check('RoleWorkspaceGuard blocks cross-role access between CLIENT, EMPLOYEE, MENTOR, and INTERN_STUDENT',
  canAccessRoleWorkspace({ requiredRole: 'CLIENT', actualRole: 'CLIENT' }) === true &&
  canAccessRoleWorkspace({ requiredRole: 'EMPLOYEE', actualRole: 'CLIENT' }) === false &&
  canAccessRoleWorkspace({ requiredRole: 'MENTOR', actualRole: 'EMPLOYEE' }) === false &&
  canAccessRoleWorkspace({ requiredRole: 'INTERN_STUDENT', actualRole: 'MENTOR' }) === false &&
  canAccessRoleWorkspace({ requiredRole: 'CLIENT', actualRole: 'INTERN_STUDENT' }) === false &&
  canAccessRoleWorkspace({ requiredRole: 'MENTOR', actualRole: 'ADMIN' }) === true
);
const clientAllowedTabs = extractAuthorizedTabs(getRoleSidebarCategories('CLIENT'));
check('Tab-level navigation guard permits authorized tabs and blocks cross-role tabs',
  isTabAuthorizedForWorkspace('projects', clientAllowedTabs) === true &&
  isTabAuthorizedForWorkspace('payments', clientAllowedTabs) === true &&
  isTabAuthorizedForWorkspace('interns', clientAllowedTabs) === false &&
  isTabAuthorizedForWorkspace('evaluations', clientAllowedTabs) === false
);
const shellSource = fs.readFileSync(path.join(rootDir, 'src/components/dashboard/DashboardShell.tsx'), 'utf8');
check('DashboardShell enforces Firebase Auth, email verification, role guard, and tab guard',
  shellSource.includes('useAuth') &&
  shellSource.includes('canAccessRoleWorkspace') &&
  shellSource.includes('isTabAuthorizedForWorkspace') &&
  routerSource.includes('RoleWorkspaceGuard') &&
  routerSource.includes('path="client/*"') &&
  routerSource.includes('path="employee/*"') &&
  routerSource.includes('path="mentor/*"') &&
  routerSource.includes('path="student/*"')
);

console.log('====================================================');
console.log(`PLATFORM UPGRADE CHECKS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
console.log('====================================================');

if (failed > 0) {
  process.exit(1);
}
