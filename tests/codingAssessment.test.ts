import * as fs from 'fs';
import * as path from 'path';
import { isRouteEligibleForAds } from '../src/lib/adEligibility';
import { normalizeOutput } from '../src/server/coding/executionAdapter';
import { generateCertificateCode, isCodeQuestionType, canManageCodingAssessments } from '../src/lib/coding/constants';

let passed = 0;
let failed = 0;

function assert(cond: boolean, name: string, detail?: string) {
  if (cond) {
    console.log(`  ✓ PASS: ${name}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${name}${detail ? ` — ${detail}` : ''}`);
    failed++;
  }
}

console.log('=== PYTHON CODING ASSESSMENT PLATFORM TESTS ===\n');

// 1. AdSense Exclusion
const codingRoutes = [
  '/coding-assessment',
  '/coding-assessment/dashboard',
  '/coding-assessment/practice',
  '/coding-assessment/exams',
  '/coding-assessment/exams/abc123',
  '/coding-assessment/editor',
  '/coding-assessment/results',
  '/coding-assessment/results/res123',
  '/coding-assessment/certificates',
  '/coding-assessment/leaderboard',
  '/evaluator/coding-assessments',
  '/evaluator/coding-assessments/questions',
  '/admin/coding-assessments',
  '/admin/coding-assessments/questions',
  '/admin/coding-assessments/submissions',
  '/verify-certificate',
  '/verify-certificate/SCS-PY-2026-ABC123',
];
for (const r of codingRoutes) {
  assert(!isRouteEligibleForAds(r), `AdSense strictly excluded on ${r}`);
}

// 2. Output Normalization
assert(normalizeOutput('hello  \r\nworld\t\n\n') === 'hello\nworld', 'normalizeOutput trims CRLF, trailing spaces and newlines');
assert(normalizeOutput('') === '', 'normalizeOutput handles empty string');

// 3. Certificate Code Format
const code = generateCertificateCode();
assert(/^SCS-PY-\d{4}-[A-Z2-9]{6}$/.test(code), `Certificate ID format valid: ${code}`);

// 4. Question Type & Role Helpers
assert(isCodeQuestionType('programming'), 'programming is code type');
assert(isCodeQuestionType('real_world'), 'real_world is code type');
assert(isCodeQuestionType('complete_code'), 'complete_code is code type');
assert(!isCodeQuestionType('mcq'), 'mcq is not code type');
assert(!isCodeQuestionType('predict_output'), 'predict_output is not code type');
assert(canManageCodingAssessments('ADMINISTRATOR'), 'ADMINISTRATOR can manage assessments');
assert(canManageCodingAssessments('MENTOR'), 'MENTOR can manage assessments');
assert(!canManageCodingAssessments('INTERN'), 'INTERN cannot manage assessments');
assert(!canManageCodingAssessments('CANDIDATE'), 'CANDIDATE cannot manage assessments');

// 5. Security Static Checks
const rules = fs.readFileSync(path.join(process.cwd(), 'firestore.rules'), 'utf8');
assert(rules.includes('match /codingQuestionSecrets/{questionId}'), 'firestore.rules protects codingQuestionSecrets');
assert(rules.includes('allow read, write: if isEvaluator();'), 'codingQuestionSecrets restricted to evaluators only');
assert(rules.includes('match /assessmentCertificates/{certificateId}'), 'firestore.rules declares assessmentCertificates');
assert(rules.includes('match /assessmentResults/{resultId}'), 'firestore.rules restricts unreleased results');

const handlers = fs.readFileSync(path.join(process.cwd(), 'src/server/coding/codingHandlers.ts'), 'utf8');
assert(!handlers.includes('eval('), 'codingHandlers does NOT use eval()');
assert(!handlers.includes('exec('), 'codingHandlers does NOT use exec()');
assert(!handlers.includes('new Function'), 'codingHandlers does NOT use new Function()');

console.log(`\n========================================`);
console.log(`TOTAL: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
console.log(`========================================`);

if (failed > 0) process.exit(1);
