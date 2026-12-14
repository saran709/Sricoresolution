# Sri Core Solutions — Zero-Cost Business Automation: Gap Analysis, Implementation Plan & Deployment Guide

## 1. Executive Summary & Zero-Cost Guarantee

This document records the architecture audit, gap analysis, incremental upgrade plan, and deployment guide for upgrading the existing **Sri Core Solutions** web application (`https://sricoresolution.vercel.app/`) into a unified, zero-cost Business Operating System.

### Verified Zero-Cost Stack Compliance
- **Frontend & Hosting**: Existing React 19 + TypeScript + Vite 6 SPA on **Vercel Hobby (Free)** (`vercel.json`).
- **Authentication & Database**: Existing **Firebase Spark Plan (Free)** — Firebase Authentication + Cloud Firestore `(default)` on project `sri-core-solutions`.
- **Serverless / Cloud Functions**: **None required** (Blaze billing is NOT enabled; no Firebase Cloud Functions or Cloud Run services are used).
- **Automation**: Browser-side deterministic automation engine (runs on-demand / session-gated without polling) + free **GitHub Actions** workflow (`.github/workflows/sricore-zero-cost-automation.yml`) well within GitHub Free's 2,000 minutes/month allowance.
- **Reporting & Exports**: Client-side `jsPDF` + `jspdf-autotable` and browser CSV generation (already installed in `package.json`; zero external API fees).
- **Charts & Analytics**: Client-side `recharts` (already installed) + optional Google Analytics free features.

---

## 2. Existing Codebase Audit & Gap Analysis

All existing public pages, routes, five-role RBAC workspaces (`ADMIN`, `CLIENT`, `EMPLOYEE`, `MENTOR`, `INTERN_STUDENT`), theme system, and Firestore collections were audited before making any edits.

| Module | Existing Capability | Identified Gaps Addressed by Upgrade |
| :--- | :--- | :--- |
| **1. Business Control Centre** | Basic counts (employees, mentors, interns, clients, active projects, pending enquiries/apps/payments) + Project Tracker + RBAC + System Insights. | Missing live verified revenue, outstanding invoices, business expenses, net profit, MRR, qualified leads, converted customers, completed projects, sales conversion rate, and real-time automation alert banner. |
| **2. CRM & Sales Automation** | Basic enquiry list, status dropdown, and 1-click project conversion. | Missing standard 6-stage pipeline (`New → Contacted → Qualified → Quotation Sent → Negotiation → Won/Lost`), pipeline board view, lead priority, assignee, follow-up scheduling, communication timeline, linked quotations, and lost-lead reason analysis. |
| **3. Financial Management** | Manual payment proof approval (`payments` collection) with revenue totals. | Missing client quotations (`quotations`), formal invoice generation & balance tracking (`invoices`), expense management (`expenses`), employee salary & intern stipend records (`payrollRecords`), P&L & cash-flow summaries, and per-project profitability. |
| **4. Project Management** | Rich project registry, historical migration reconciler, filters, and visibility toggles. | Missing inline team allocation (manager/employees/interns), milestone management with auto-progress calculation, task & deadline tracking inside project view, client approval/delivery confirmation, and maintenance agreement linking. |
| **5. HR & Internship Management** | Separate Employees, Mentors, Interns, Candidates, Attendance, and Leave pages with human approvals. | Missing unified salary/stipend compensation records with human approval gates, attendance/task performance rollups per employee/intern, and cross-module HR visibility. |
| **6. Recurring Revenue** | Not present. | Added full `subscriptions` collection and `/admin/subscriptions` module supporting monthly/quarterly/annual plans, MRR/ARR tracking, renewal dates, expiration tracking, renewal reminders, and renewal invoice generation. |
| **7. Automation Engine** | Auto-attendance window (`9 AM – 4 PM`) and expired unverified account sweep. | Added centralized browser-side `businessAutomationEngine.ts`, `/admin/automation` console, overdue invoice/task/lead/renewal alert sweeps, browser Notifications API integration, daily/monthly report snapshots (`automationLogs`), and scheduled GitHub Actions workflow. |
| **8. Analytics** | Basic 4-card KPI summary and single CSV export. | Upgraded `/admin/reports` into multi-tab Executive Analytics: Daily Business, Weekly Sales & Funnel, Monthly Financial & Revenue Trends, Customer Acquisition & Lost Lead Analysis, Service Profitability, and Employee Productivity with CSV & PDF exports. |
| **9. Security** | Strong 5-role RBAC rules for existing collections. | Extended `firebase-blueprint.json`, `security_spec.md`, and `firestore.rules` with strict schemas, `isValidId()`, field allowlists, and role isolation for all 7 new collections (`quotations`, `invoices`, `expenses`, `payrollRecords`, `subscriptions`, `automationLogs`, `resourceUsage`), blocking unauthorized payment verification and cross-user salary access. |
| **10. Free-Tier Resource Control** | Per-user role quotas (`quotas` collection). | Added `resourceQuotaTracker.ts` and `/admin/resources` monitor tracking Firestore reads/writes/deletes, storage consumption, Auth MAU, automation runs, hosting limits, quota warnings (70%/85%/90%), and automatic Graceful Degradation (Cache-First / Low-Read Mode). |

---

## 3. Incremental Implementation & Rollback Strategy

1. **Preserve Existing Data & Routes**: Zero breaking changes to any existing Firestore collection or document structure. All new fields on `enquiries` and `projects` are optional and backwards-compatible.
2. **Additive Collections**: New business modules store records in dedicated top-level collections (`quotations`, `invoices`, `expenses`, `payrollRecords`, `subscriptions`, `automationLogs`, `resourceUsage`) governed by explicit Firestore Security Rules.
3. **Backup Procedure Before Production Cutover**:
   - Export current collections from Firebase Console (or via existing Admin CSV exports & `Projects` migration snapshot).
   - Tag the current Git commit prior to merging (`git tag pre-automation-upgrade`).
   - Deploy `firestore.rules` first, validate with `tests/firestoreRulesSecurity.test.ts` and `npx eslint firestore.rules`, then deploy frontend via Vercel.

---

## 4. Deployment Instructions (Vercel + Firebase Spark)

### A. Firebase Spark Security Rules Deployment
1. Verify rules lint cleanly with zero errors:
   ```bash
   npx eslint firestore.rules
   ```
2. Deploy rules to Firebase project `sri-core-solutions` (works on the free Spark plan):
   ```bash
   firebase deploy --only firestore:rules --project sri-core-solutions
   ```
3. Verify the database remains on the **Spark (No-cost)** plan in Firebase Console → Usage and Billing. Do **not** upgrade to Blaze or deploy Cloud Functions.

### B. Vercel Hobby Deployment
1. Confirm the production build and TypeScript check pass locally:
   ```bash
   npm run lint
   npm run build
   ```
2. Push to the connected GitHub repository (`main` branch). Vercel automatically builds and deploys `https://sricoresolution.vercel.app/` using `vercel.json`.
3. Ensure no private service-account keys or admin credentials exist in `VITE_*` variables or committed files. Only public Firebase web config is used in the browser; all privileged access is enforced by Firebase Auth + Firestore Security Rules.

### C. GitHub Actions Free Automation Setup
1. The workflow `.github/workflows/sricore-zero-cost-automation.yml` runs daily at 02:30 UTC and on pull requests using only public repo checks (TypeScript, build, security rules ESLint, zero-cost dependency check, and test suites).
2. Estimated monthly consumption: ~15–25 minutes/month (under 1.5% of GitHub Free's 2,000-minute allowance).
