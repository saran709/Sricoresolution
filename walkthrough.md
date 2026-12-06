# Security Summary

Complete security, RBAC, database, and workflow audit and remediation for the **Sri Core Solutions** production application (`sri-core-solutions`).

- **Zero Self-Role Escalation**:
  - Frontend registration (`src/pages/Register.tsx`) and user profile creation rules (`firestore.rules` lines 242–264) restrict self-registration roles strictly to non-privileged roles (`CLIENT`, `CANDIDATE`, `INTERN`, `INTERN_STUDENT`).
  - Self-updates to `/users/{userId}` (`firestore.rules` lines 267–281) enforce `affectedKeys().hasOnly(['firstName', 'lastName', 'displayName', 'phone', 'phoneNumber', 'photoUrl', 'company', 'bio', 'skills', 'resumeUrl', 'portfolioUrl', 'education', 'updatedAt', 'lastLogin'])`, preventing users from mutating `role`, `canonicalRole`, `isActive`, `status`, `permissionOverrides`, or `limitOverrides`.
  - Bulk CSV user import (`src/pages/admin/Users.tsx`) prevents assigning `ADMINISTRATOR` unless executed by the verified bootstrap Super Admin (`saranramesh709@gmail.com`).
- **Server-Side RBAC & Ownership Verification**:
  - Backend API endpoints (`src/server/apiRoutes.ts`, `src/server/apiHandlers.ts`, `src/server/rbacHandlers.ts`) verify Firebase ID tokens and authoritative Firestore user profiles (`users/{uid}`) before executing privileged mutations (`/api/rbac/*`, `/api/admin/*`, `/api/payments/*`).
  - Site-wide permission matrix mutations (`settings/rbac_config`, `websiteContent/*`) are restricted to the verified site owner (`saranramesh709@gmail.com`).
- **Payment Integrity & Verification**:
  - Submitting a payment proof link (`CheckoutButton.tsx` / `apiHandlers.ts` / `firestore.rules` lines 641–656) creates records strictly with `status: 'PENDING'` and `verificationStatus: 'pending'`. Clients cannot self-approve payments or trigger refunds; only authorized administrators can mark a payment as `SUCCESS` (`verified`) or process refunds.
- **Idempotent Conversions & Atomic Batch Operations**:
  - **Enquiry → Project Conversion** (`src/pages/admin/Enquiries.tsx`): Uses a deterministic document ID (`proj_from_enq_${enquiry.id}`), a `convertingId` concurrency lock, and an atomic `writeBatch` that creates the project, marks the enquiry `CONVERTED`, and notifies the client.
  - **Candidate → Intern Conversion** (`src/pages/admin/Candidates.tsx`, `src/pages/admin/Internships.tsx`): Uses an atomic `writeBatch` that updates `users/{id}` (`role: 'INTERN'`, `canonicalRole: 'INTERN_STUDENT'`), updates matching `internship_applications` to `'approved'`, and sends an in-app notification.
- **Firestore Query Bounding & Performance**:
  - All collection queries and real-time `onSnapshot` listeners across admin and role dashboards enforce explicit `limit(...)` bounds and share TanStack Query caches (`src/hooks/useDashboardQueries.ts`).

## PoC Verification

Automated security and functional verification suites were executed against the application handlers, RBAC engine, and Firestore security rules:

1. **Privilege Escalation Prevention PoC**:
   - Verified that a non-admin user attempting to escalate `role` or `canonicalRole` to `ADMIN` / `ADMINISTRATOR` via `/users/{uid}` update, `/api/rbac/assign-role`, or CSV import is rejected with HTTP `403` / Firestore permission denial.
2. **Payment Self-Approval Prevention PoC**:
   - Verified that client payment proof submissions enforce `status == 'PENDING'` and `verificationStatus == 'pending'`, and that non-admin attempts to update `/payments/{paymentId}` to `SUCCESS` are blocked by both `firestore.rules` and `/api/payments/verify`.
3. **Idempotent Conversion PoC**:
   - Verified that converting an enquiry to a project writes to deterministic key `proj_from_enq_${enquiry.id}` and blocks duplicate conversion when `status === 'CONVERTED'`.
4. **Full Automated Test Execution**:
   - `npx tsx tests/adPolicyCompliance.test.ts` — Passed all checks.
   - `npx tsx tests/fullApplicationAudit.test.ts` — Passed all checks.
