import {
  isRouteEligibleForAds,
  isPublicAdPage,
  isDashboardOrPrivateRoute,
  STRICTLY_EXCLUDED_PATTERNS,
  ELIGIBLE_CONTENT_ROUTES,
} from '../src/lib/adEligibility';
import * as fs from 'fs';
import * as path from 'path';

let passed = 0;
let failed = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    console.log(`  ✓ PASS: ${message}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${message}`);
    failed++;
  }
}

console.log('=== [1] TESTING ROUTE-LEVEL AD ELIGIBILITY POLICY ===');

const excludedRoutes = [
  '/login',
  '/register',
  '/setup',
  '/forgot-password',
  '/unauthorized',
  '/dashboard',
  '/dashboard/my-projects',
  '/admin',
  '/admin/settings',
  '/admin/payments',
  '/contact',
  '/enquiry',
  '/internships/apply',
  '/privacy',
  '/terms',
  '/editorial-policy',
  '/non-existent-404-page'
];

for (const route of excludedRoutes) {
  const eligible = isRouteEligibleForAds(route);
  assert(!eligible, `Excluded route '${route}' must NOT be eligible for Google Ads`);
}

const eligibleRoutes = [
  '/projects',
  '/projects/quality-inspection',
  '/projects/iot-dashboard',
  '/projects/health-api',
  '/solutions/software',
  '/solutions/hardware',
  '/solutions/ai-ml',
  '/services/research',
  '/services'
];

for (const route of eligibleRoutes) {
  const eligible = isRouteEligibleForAds(route);
  assert(eligible, `Substantive content route '${route}' must be ELIGIBLE for Google Ads`);
}

const dashboardRoutes = [
  '/dashboard',
  '/dashboard/client',
  '/dashboard/employee',
  '/dashboard/mentor',
  '/dashboard/student',
  '/dashboard/intern',
  '/dashboard/my-projects',
  '/admin',
  '/admin/permissions',
  '/admin/settings',
  '/admin/users',
  '/login',
  '/register',
];

for (const route of dashboardRoutes) {
  assert(isDashboardOrPrivateRoute(route), `Route '${route}' must be classified as dashboard/private`);
  assert(!isPublicAdPage(route), `Dashboard/private route '${route}' must NEVER load public ads`);
}

for (const route of ['/', '/about', '/projects', '/projects/quality-inspection', '/services', '/careers', '/internships']) {
  assert(isPublicAdPage(route), `Public page '${route}' must be eligible for public-page ads`);
}

console.log('\n=== [2] TESTING INDEX.HTML CLEANLINESS & ADSENSE TAGS ===');
const indexHtml = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf8');

assert(!indexHtml.includes('monetag'), 'index.html must NOT contain Monetag meta or scripts');
assert(!indexHtml.includes('quge5.com'), 'index.html must NOT contain intrusive 3rd-party ad scripts');
assert(!indexHtml.includes('afders.org'), 'index.html must NOT globally load afders.org on dashboard routes');
assert(!indexHtml.includes('bicea.org'), 'index.html must NOT globally load bicea.org on dashboard routes');
assert(indexHtml.includes('ca-pub-5684687588450520'), 'index.html must contain Google AdSense account ID');
assert(indexHtml.includes('adsbygoogle.js'), 'index.html must include official Google AdSense script');

console.log('\n=== [3] TESTING LAYOUT & DASHBOARD INTEGRITY ===');
const mainLayout = fs.readFileSync(path.join(process.cwd(), 'src/components/layout/MainLayout.tsx'), 'utf8');
assert(!mainLayout.includes('<AmpAd'), 'MainLayout.tsx must NOT render global AmpAd');
assert(!mainLayout.includes('<AdUnit'), 'MainLayout.tsx must NOT render global AdUnit');

const myProjects = fs.readFileSync(path.join(process.cwd(), 'src/components/dashboard/MyProjects.tsx'), 'utf8');
assert(!myProjects.includes('AdSlot'), 'MyProjects dashboard component must NOT import or render AdSlot');

console.log('\n=== [4] TESTING PRIVACY & TRUST POLICY DISCLOSURES ===');
const privacyContent = fs.readFileSync(path.join(process.cwd(), 'src/pages/Privacy.tsx'), 'utf8');
assert(privacyContent.includes('Google LLC') || privacyContent.includes('Google AdSense'), 'Privacy.tsx must disclose Google AdSense');
assert(privacyContent.includes('DoubleClick') || privacyContent.includes('advertising cookies'), 'Privacy.tsx must disclose advertising cookies');
assert(privacyContent.includes('google.com/settings/ads'), 'Privacy.tsx must link to Google Ads Settings opt-out');
assert(privacyContent.includes('aboutads.info/choices') || privacyContent.includes('networkadvertising.org'), 'Privacy.tsx must provide industry opt-out links');

const footerContent = fs.readFileSync(path.join(process.cwd(), 'src/components/layout/Footer.tsx'), 'utf8');
assert(footerContent.includes('/privacy'), 'Footer.tsx must link to Privacy Policy');
assert(footerContent.includes('/terms'), 'Footer.tsx must link to Terms of Service');
assert(footerContent.includes('/editorial-policy'), 'Footer.tsx must link to Editorial Policy');

console.log('\n=== [5] TESTING SITEMAP & ROBOTS.TXT ===');
const sitemap = fs.readFileSync(path.join(process.cwd(), 'public/sitemap.xml'), 'utf8');
assert(sitemap.includes('/editorial-policy'), 'sitemap.xml must include /editorial-policy');
assert(sitemap.includes('/internships'), 'sitemap.xml must include /internships');
assert(!sitemap.includes('/admin'), 'sitemap.xml must NOT list /admin');
assert(!sitemap.includes('/dashboard'), 'sitemap.xml must NOT list /dashboard');

const robots = fs.readFileSync(path.join(process.cwd(), 'public/robots.txt'), 'utf8');
assert(robots.includes('Disallow: /admin'), 'robots.txt must disallow /admin');
assert(robots.includes('Disallow: /dashboard'), 'robots.txt must disallow /dashboard');

console.log('\n=== [6] TESTING ADS.TXT EXISTENCE & FORMAT ===');
const adsTxtExists = fs.existsSync(path.join(process.cwd(), 'public/ads.txt'));
assert(adsTxtExists, 'public/ads.txt must exist');
if (adsTxtExists) {
  const adsTxt = fs.readFileSync(path.join(process.cwd(), 'public/ads.txt'), 'utf8');
  assert(adsTxt.includes('google.com, pub-5684687588450520, DIRECT, f08c47fec0942fa0'), 'ads.txt must contain the correct publisher declaration');
}

console.log('\n=== [7] TESTING ADBLOCK-RESILIENT AUTHENTICATION & GOOGLE ADS ISOLATION ===');
const firebaseTs = fs.readFileSync(path.join(process.cwd(), 'src/lib/firebase.ts'), 'utf8');
assert(firebaseTs.includes('initializeAuth'), 'firebase.ts must use initializeAuth with persistence fallback chain');
assert(firebaseTs.includes('inMemoryPersistence'), 'firebase.ts must include inMemoryPersistence fallback for strict privacy/adblock shields');
assert(firebaseTs.includes('experimentalAutoDetectLongPolling: true'), 'firebase.ts must enable experimentalAutoDetectLongPolling for blocked WebChannel streams');

const authContextTs = fs.readFileSync(path.join(process.cwd(), 'src/contexts/AuthContext.tsx'), 'utf8');
assert(authContextTs.includes('fallbackHydrateWhenStreamBlocked'), 'AuthContext.tsx must fall back cleanly when Firestore onSnapshot is blocked by ad blockers');
assert(authContextTs.includes('buildInMemoryFallbackRaw'), 'AuthContext.tsx must provide an in-memory fallback profile when Firestore is unreachable');

const googleAuthTs = fs.readFileSync(path.join(process.cwd(), 'src/lib/googleAuth.ts'), 'utf8');
assert(googleAuthTs.includes('signInWithGoogleRedirectFallback'), 'googleAuth.ts must export explicit redirect fallback for adblock-blocked popups');
assert(googleAuthTs.includes('auth/internal-error'), 'googleAuth.ts must handle adblock-induced auth/internal-error popup failures');

const adGuardTs = fs.readFileSync(path.join(process.cwd(), 'src/hooks/useAdPolicyGuard.ts'), 'utf8');
assert(adGuardTs.includes('scrubResidualAdElements'), 'useAdPolicyGuard.ts must scrub residual Google AdSense overlays on auth/dashboard routes');

const appTsx = fs.readFileSync(path.join(process.cwd(), 'src/App.tsx'), 'utf8');
assert(appTsx.includes('useAdPolicyGuard'), 'App.tsx must mount useAdPolicyGuard globally across all routes');

const vercelJson = fs.readFileSync(path.join(process.cwd(), 'vercel.json'), 'utf8');
assert(vercelJson.includes('Cross-Origin-Opener-Policy') && vercelJson.includes('same-origin-allow-popups'), 'vercel.json must set Cross-Origin-Opener-Policy: same-origin-allow-popups for OAuth popups');
assert(vercelJson.includes('/__/auth/:path*'), 'vercel.json must include same-origin /__/auth/:path* Firebase auth rewrite');

console.log(`\n========================================`);
console.log(`TOTAL CHECKS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
console.log(`========================================`);

if (failed > 0) {
  process.exit(1);
} else {
  console.log('ALL ADSENSE POLICY COMPLIANCE TESTS PASSED SUCCESSFULLY!');
}
