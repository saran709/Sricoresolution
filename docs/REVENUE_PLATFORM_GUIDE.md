# Sri Core Solutions — Multi-Revenue Business Platform Operational Manual

> **Scope**: Zero-cost production architecture running on **Firebase Spark (Free Tier)**, **Vercel Hobby**, **React 19 + TypeScript + Vite**, **Cloud Firestore**, and **Firebase Authentication** (`https://sricoresolution.vercel.app/`).

---

## 1. System Architecture

The platform extends the existing Sri Core Solutions corporate portal and 5-role workspace (`ADMIN`, `CLIENT`, `EMPLOYEE`, `MENTOR`, `INTERN_STUDENT`) with seven integrated, zero-fee revenue streams without duplicating authentication, dashboards, or core collections.

- **Frontend SPA**: React 19, TypeScript, Tailwind CSS, React Router, TanStack React Query (with explicit `staleTime` caching to protect Firestore Spark read quotas), Recharts, `qrcode`, and `jsPDF`.
- **Backend / Serverless**: Optional Express/Vercel route (`server.ts`) restricted to allowed origins (`https://sricoresolution.vercel.app` and local dev). Zero Firebase Cloud Functions or Blaze-only services.
- **Data Layer**: Cloud Firestore (`(default)` database) with strict RBAC security rules (`firestore.rules`) and composite indexes (`firestore.indexes.json`).
- **Ad Policy Boundary**: Google AdSense loads strictly on public content pages and is structurally blocked across `/admin/*`, `/dashboard/*`, `/login`, `/register`, `/enquiry`, `/contact`, and policy routes.

---

## 2. Database Schema

### Preserved Existing Collections
`users`, `enquiries`, `projects`, `payments`, `quotations`, `invoices`, `expenses`, `payrollRecords`, `subscriptions`, `tickets`, `tasks`, `internships`, `internship_applications`, `notifications`, `activity_history`, `auditLogs`, `settings`, `permissions`, `quotas`, `automationLogs`, `resourceUsage`.

### Multi-Revenue Extension Collections
| Collection | Purpose | Access Scope |
|---|---|---|
| `software_products` | Ready-to-deploy SaaS catalog | Public read (`active`/`coming_soon`), ADMIN write |
| `digital_products` | Public digital source-code catalog (zero private URLs) | Public read (`active`), ADMIN write (enforced no secret fields) |
| `digital_product_secrets` | Private download/release URLs & setup instructions | Strictly ADMIN read/write |
| `digital_entitlements` | Buyer license keys & active download links | Buyer read strictly when `status == 'active'`, ADMIN write |
| `maintenance_plans` | Basic (₹499), Standard (₹999), Premium (₹2,499) plans | Public read (`active`), ADMIN write |
| `training_programs` | Optional paid technical courses (`isPaidTrainingOnly: true`) | Public read (`active`/`upcoming`), ADMIN write |
| `training_enrolments` | Learner progress, access notes & certificate codes | Owner read/progress update, ADMIN create/certify/revoke |
| `consultation_services` | Technical advisory & audit packages | Public read (`active`), ADMIN write |
| `consultation_bookings` | Scheduled sessions, meeting URLs & written summaries | Owner create (`pending_payment`)/read, ADMIN manage |
| `consultation_slots` | Zero-PII date/slot occupancy lock (`YYYY-MM-DD__SLOT`) | Authenticated read/create (`reserved`), ADMIN update/delete |
| `product_orders` | Unified manual UPI/bank order queue (`SCS-ORD-YYYY-XXXXXX`) | Owner create (`pending_payment`/`payment_submitted`)/resubmit UTR, ADMIN verify/reject/refund |
| `referral_partners` | Partner applications, rates & lifetime payout totals | Owner create (`pending`)/read, ADMIN approve/suspend/pay |
| `referral_codes` | Zero-PII public lookup (`code`, `partnerId`, `active`) | Public read when `active == true`, ADMIN write |
| `referral_transactions` | Deterministic `ref_<orderId>` commission ledger | Partner read own, ADMIN create/update |
| `commission_records` | Manual UPI/bank payout audit history | Partner read own, ADMIN create/update |

---

## 3. Firebase Security Rules Summary

1. **Zero Self-Verification**: Buyers cannot set `status: 'verified'`, `verifiedBy`, `verifiedAt`, or `linked*Id` on `product_orders`.
2. **3-Tier Digital Vault Isolation**:
   - `digital_products` rules explicitly reject any write containing `deliveryUrl`, `downloadUrl`, `secretKey`, `privateRepoUrl`, or `accessInstructions`.
   - `digital_product_secrets` is strictly locked to `isAdmin()`.
   - `digital_entitlements` is readable by the buyer only when `userId == request.auth.uid && status == 'active'`.
3. **Zero-PII Lookups**: `referral_codes` and `consultation_slots` store zero email addresses, phone numbers, or private customer notes.
4. **Student Protection Guard**: `training_programs` enforces `isPaidTrainingOnly == true`. Internships (`/internships`, `/internships/apply`) remain 100% free with zero fee collection.
5. **Immutable Audit & Anti-Escalation**: Users cannot modify their own `role` or `status`; `auditLogs` and `activity_history` remain append-only.

---

## 4. Seven Revenue Modules

1. **Custom Software Projects** (`/services`, `/services/:slug`, `/enquiry`): 12 structured service detail pages feeding CRM enquiries, PDF quotations, milestone projects, and client invoicing.
2. **Software Products & SaaS** (`/products`, `/products/:slug`, `/pricing`): 7 ready-to-deploy business applications with Monthly, Annual, and One-Time deployment options.
3. **Digital Products & Source Code Store** (`/digital-store`): Searchable catalog with spec preview modal and 3-tier protected delivery vault.
4. **Monthly Maintenance Plans** (`/maintenance`): ₹499 / ₹999 / ₹2,499 recurring care tiers separating maintenance bug fixes from new feature scope requests.
5. **Paid Technical Training Academy** (`/training`): Optional instructor-led cohorts with syllabus, learner progress tracking, and verifiable certificate codes (`SCS-TRN-YYYY-XXXXXX`).
6. **Technical Consultations** (`/consultations`): Overlap-protected slot locking via `consultation_slots`, meeting link delivery, and written technical action plans.
7. **Referral & Affiliate Program** (`/partners`): Automatic `?ref=CODE` session capture, self-referral blocking, deterministic `ref_<orderId>` de-duplication, and manual payout tracking.

---

## 5. Manual Payment Verification Manual

1. **Configure Real Company Bank & UPI Details**: Go to `/admin/settings` and set your official UPI ID, Account Name, Account Number, IFSC, and optional GSTIN.
2. **Customer Checkout**: Customer opens checkout modal, receives a unique order number (`SCS-ORD-...`), scans the generated UPI QR code or completes NEFT/IMPS, and submits their 12-digit UTR/reference number (plus optional receipt link).
3. **Bank Statement Check**: Open `/admin/revenue` → **Orders** tab. Match the exact UTR and INR amount inside your bank or UPI merchant app.
4. **Verify & Activate**: Click **Verify & Activate**. The system automatically:
   - Checks `checkDuplicateVerifiedTransactionRef()` to block duplicate UTR reuse across verified orders.
   - Records a verified `payments` ledger entry (counting toward Today's, Monthly, and All-Time Verified Revenue).
   - Activates the linked digital entitlement, SaaS/maintenance subscription, training enrolment, or consultation booking.
   - Accrues a deterministic `ref_<orderId>` referral commission if an approved non-self partner referred the buyer.
   - Sends an in-app notification and unlocks the downloadable PDF receipt.
5. **Reject or Refund**: If a UTR does not match, click **Reject** with a reason so the buyer can resubmit. If a verified order must be refunded, click **Refund**—the system marks the payment `REFUNDED` and automatically revokes linked entitlements, subscriptions, enrolments, or bookings.

---

## 6. Admin User Guide (`/admin/revenue`)

- **Top KPI Strip**: Displays Today's Verified Collections, This Month's Verified Collections, All-Time Multi-Stream Verified Revenue, and Pending Verification Queue count.
- **Executive PDF & CSV Exports**: Click **Executive PDF** for a printable leadership summary or **Export CSV** for accounting spreadsheets.
- **Tabs**:
  - **Orders**: Filter by status, search by order number/UTR/buyer, paginate, verify, reject, download PDF receipt, or refund.
  - **Analytics & Streams**: Recharts bar charts comparing Verified vs Pending revenue across streams and a 6-month verified collection trend.
  - **Digital Vault**: Save private package/release URLs and buyer instructions inside `digital_product_secrets`.
  - **Consultations**: Update booking status, attach Google Meet/Zoom URLs, and publish written technical summaries.
  - **Training**: Share cohort LMS/repo instructions, update completion status, and issue verifiable `SCS-TRN-...` certificates.
  - **Partners**: Approve or suspend partner applications, review accrued commissions, and record manual UPI/bank payouts.
  - **Catalog Manager**: Publish or archive Software Products, Digital Store Kits, and Paid Training Cohorts directly in Firestore.

---

## 7. Customer User Guide (`/dashboard`)

Authenticated customers access all purchases inside **Client Dashboard → Purchases, Downloads & Bookings**:
- **Orders**: Track order status, submit/resubmit UTR proof, and download verified PDF receipts.
- **Downloads**: Copy commercial license keys and access protected release links once verified.
- **Training**: Check off completed syllabus modules, read cohort notes, and download verified completion certificates.
- **Consultations**: View confirmed slot date/time, join via meeting link, and read written post-session summaries.
- **Subscriptions & Quotations**: View active SaaS/maintenance plans and approve/request revisions on custom project quotations.
- **Partner Earnings**: Approved partners monitor referred sales, commission balances, and payout references.

---

## 8. Product Management Guide

1. Go to `/admin/revenue` → **Catalog Manager**.
2. Choose **Software Products**, **Digital Store**, or **Paid Training**.
3. Fill in the form and click **Publish**. Items appear immediately on `/products`, `/digital-store`, or `/training`.
4. For any new Digital Store item, immediately switch to the **Digital Vault** tab and save its private `https://` release URL and setup instructions so verified buyers receive working downloads automatically.
5. Click **Archive** to hide an item from public storefronts without deleting historical customer orders or entitlements.

---

## 9. Training Management Guide

1. Publish new cohorts via **Catalog Manager → Paid Training** (`isPaidTrainingOnly: true` is enforced automatically).
2. When a learner pays and you verify their order in the **Orders** tab, their `training_enrolments` record activates automatically.
3. Open the **Training** tab → click **Manage / Certify** on any learner to share live class links, starter repo URLs, or cohort notes.
4. Once the learner finishes the capstone, check **"Mark completed (100%) and issue verifiable Training Certificate Code now"** and save. The learner receives an instant notification and certificate code.

---

## 10. Deployment & Rollback Checklist

### Deployment Steps
1. Verify TypeScript & bundle build: `npm run build` and `npm run lint`.
2. Lint Firestore rules: `npx eslint firestore.rules` (must report 0 errors).
3. Run automated verification suites:
   - `npx tsx tests/revenuePlatformVerification.test.ts`
   - `npx tsx tests/businessAutomationAndSecurity.test.ts`
   - `npx tsx tests/adPolicyCompliance.test.ts`
4. Deploy Firestore rules (`firestore.rules`) and composite indexes (`firestore.indexes.json`) to Firebase project `sri-core-solutions`.
5. Push to the connected GitHub repository branch; Vercel builds and deploys automatically to `https://sricoresolution.vercel.app/`.

### Rollback Procedure
- **Frontend**: Revert commit in GitHub or promote the previous healthy deployment in the Vercel Dashboard (zero downtime, instant rollback).
- **Security Rules**: Restore the previous rules revision inside Firebase Console → Firestore Database → Rules → Version History.
- **Database Safety**: All new collections are additive; rolling back frontend code never corrupts or deletes existing client, project, or internship records.

---

## 11. Free-Tier Limitations (Firebase Spark & Vercel Hobby)

| Resource | Free Allowance | Built-In Safeguard |
|---|---|---|
| Firestore Reads | 50,000 / day | React Query `staleTime` caching (2–10 min), bounded `limit()` queries, zero unbounded `onSnapshot` tables |
| Firestore Writes | 20,000 / day | Client-side PDF generation (`jsPDF`), batched admin operations, local `resourceQuotaTracker` telemetry |
| Firestore Storage | 1 GiB | External Drive/private release URLs in `digital_product_secrets` instead of storing large ZIP binaries in Firestore |
| Cloud Functions | Not used (Blaze only) | 100% client-verified RBAC rules + atomic Admin verification flows in `revenueOrderEngine.ts` |
| Automated Email | Not used (paid SMTP/API) | In-app `notifications` collection + browser notifications + downloadable PDFs |
| Vercel Hobby | 100 GB bandwidth / mo | Lazy-loaded routes, code-split bundles, static asset caching |

---

## 12. Future Upgrade Recommendations (When Monthly Revenue Exceeds ₹1,00,000)

1. **Automated Payment Gateway (Razorpay / Cashfree)**: Plug webhook verification into `product_orders` once order volume makes manual UTR matching exceed 15 minutes/day, while keeping UPI manual fallback for high-ticket custom project invoices.
2. **Transactional Email Service (Resend / Postmark)**: Send automated branded order receipts, consultation calendar `.ics` invites, and renewal reminders via a lightweight API route.
3. **Firebase Storage Signed URLs / Private GitHub App**: Automate time-limited binary downloads or private GitHub repository invitations for high-volume digital store buyers.
4. **Automated GST E-Invoicing & Tally Export**: Extend CSV exports with HSN/SAC tax summaries and GSTR-1 formatted sheets.
